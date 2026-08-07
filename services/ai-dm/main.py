import os
import re
import asyncio
from typing import List, Optional, Dict, Any
from fastapi import FastAPI, HTTPException, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
import httpx
from motor.motor_asyncio import AsyncIOMotorClient
from langchain_community.vectorstores import Chroma
from langchain_community.embeddings import OllamaEmbeddings

def generate_monster_stats(name: str, hp: int) -> dict:
    name_lower = name.lower()
    if "goblin" in name_lower:
        return {"ac": 12, "dexterity_modifier": 2, "attack_bonus": 2, "damage_dice": "1d6", "damage_modifier": 1}
    elif "orc" in name_lower:
        return {"ac": 13, "dexterity_modifier": 1, "attack_bonus": 3, "damage_dice": "1d8", "damage_modifier": 2}
    elif "esqueleto" in name_lower or "skeleton" in name_lower:
        return {"ac": 11, "dexterity_modifier": 1, "attack_bonus": 2, "damage_dice": "1d6", "damage_modifier": 1}
    elif "lobo" in name_lower or "wolf" in name_lower:
        return {"ac": 13, "dexterity_modifier": 2, "attack_bonus": 3, "damage_dice": "1d6", "damage_modifier": 1}
    elif "dragão" in name_lower or "dragon" in name_lower:
        return {"ac": 18, "dexterity_modifier": 0, "attack_bonus": 8, "damage_dice": "2d10", "damage_modifier": 4}
    else:
        ac = 10 + (hp // 10)
        dex = 0 + (hp // 15)
        atk = 1 + (hp // 10)
        dmg_mod = 0 + (hp // 15)
        dice = "1d6" if hp < 20 else "1d8" if hp < 40 else "2d6"
        return {"ac": ac, "dexterity_modifier": dex, "attack_bonus": atk, "damage_dice": dice, "damage_modifier": dmg_mod}

app = FastAPI(title="OpenRPG AI Dungeon Master Service")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Service URLs from env
OLLAMA_HOST = os.getenv("OLLAMA_HOST", "http://localhost:11434")
CHARACTER_SERVICE_URL = os.getenv("CHARACTER_SERVICE_URL", "http://localhost:8002")
CAMPAIGN_SERVICE_URL = os.getenv("CAMPAIGN_SERVICE_URL", "http://localhost:8003")
COMBAT_SERVICE_URL = os.getenv("COMBAT_SERVICE_URL", "http://localhost:8004")
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "gemma3:4b")

# Global variables
vector_store = None
model_pull_status = "idle"  # idle, pulling, ready, failed

async def pull_model_task():
    global model_pull_status
    client = httpx.AsyncClient(timeout=600.0)
    print(f"Checking if Ollama has model '{OLLAMA_MODEL}'...")
    try:
        response = await client.get(f"{OLLAMA_HOST}/api/tags")
        if response.status_code == 200:
            models = [m["name"] for m in response.json().get("models", [])]
            if any(OLLAMA_MODEL in m for m in models):
                print(f"Model '{OLLAMA_MODEL}' is already pulled.")
                model_pull_status = "ready"
                return
        
        print(f"Model '{OLLAMA_MODEL}' not found. Pulling in background with stream...")
        model_pull_status = "pulling"
        import json
        async with client.stream("POST", f"{OLLAMA_HOST}/api/pull", json={"name": OLLAMA_MODEL, "stream": True}) as pull_response:
            if pull_response.status_code == 200:
                async for line in pull_response.aiter_lines():
                    if line:
                        try:
                            data = json.loads(line)
                            if "status" in data:
                                # Print progress updates without cluttering too much
                                if "downloading" in data.get("status", "") and "completed" in data:
                                    pct = (data["completed"] / data["total"]) * 100
                                    print(f"Pulling {OLLAMA_MODEL}: {pct:.1f}%", end="\r", flush=True)
                                else:
                                    print(f"Ollama: {data['status']}")
                        except Exception:
                            pass
                print(f"\nModel '{OLLAMA_MODEL}' pulled successfully.")
                model_pull_status = "ready"
            else:
                model_pull_status = "failed"
                error_msg = await pull_response.aread()
                print(f"\nFailed to pull model: {error_msg}")
    except Exception as e:
        print(f"Error pulling model: {e}")
        model_pull_status = "failed"
    finally:
        await client.aclose()



def initialize_vector_store():
    global vector_store
    try:
        rulebook_path = os.path.join(os.path.dirname(__file__), "rulebook.txt")
        if not os.path.exists(rulebook_path):
            print(f"Warning: {rulebook_path} not found.")
            return

        with open(rulebook_path, "r", encoding="utf-8") as f:
            text = f.read()

        # Split rulebook by double newlines into chunks
        chunks = [chunk.strip() for chunk in text.split("\n\n") if chunk.strip()]
        
        print(f"Indexing {len(chunks)} rulebook chunks into ChromaDB...")
        embeddings = OllamaEmbeddings(base_url=OLLAMA_HOST, model=OLLAMA_MODEL)
        vector_store = Chroma.from_texts(
            texts=chunks,
            embedding=embeddings,
            persist_directory=None # in-memory
        )
        print("ChromaDB initialized successfully.")
    except Exception as e:
        print(f"Error initializing ChromaDB: {e}")

@app.on_event("startup")
async def startup():
    asyncio.create_task(pull_model_task())
    # Wait a moment for Ollama to be up before starting Chroma initialization
    await asyncio.sleep(5)
    initialize_vector_store()

class ChatRequest(BaseModel):
    campaign_id: str = Field(min_length=1, max_length=100)
    message: str = Field(min_length=1, max_length=4_000)

@app.post("/chat")
async def chat(req: ChatRequest):
    global model_pull_status
    if model_pull_status == "pulling":
        raise HTTPException(
            status_code=503,
            detail=f"Ollama model '{OLLAMA_MODEL}' is still downloading. Please wait."
        )

    # 1. Fetch Campaign State
    async with httpx.AsyncClient() as client:
        try:
            r = await client.get(f"{CAMPAIGN_SERVICE_URL}/campaign/{req.campaign_id}")
            if r.status_code != 200:
                raise HTTPException(status_code=404, detail="Campaign not found")
            campaign = r.json()
        except HTTPException:
            raise
        except httpx.HTTPError as e:
            raise HTTPException(status_code=500, detail=f"Failed to reach Campaign Service: {str(e)}")

        if campaign.get("status") == "FAILED":
            return {
                "narrative": "Todos os heróis pereceram. A campanha foi encerrada. Fim de jogo.",
                "combat_log": [],
                "player_status": None,
                "campaign_ended": True
            }

        # 2. Fetch Player Character Sheet
        if not campaign.get("players"):
            raise HTTPException(status_code=400, detail="No players registered in this campaign")
        
        player_id = campaign["players"][0]
        try:
            r = await client.get(f"{CHARACTER_SERVICE_URL}/character/{player_id}")
            if r.status_code != 200:
                raise HTTPException(status_code=404, detail="Character not found")
            character = r.json()
        except HTTPException:
            raise
        except httpx.HTTPError as e:
            raise HTTPException(status_code=500, detail=f"Failed to reach Character Service: {str(e)}")

    # 3. Detect and Resolve Combat if action is an attack
    combat_triggered = False
    combat_log = []
    
    combat_keywords = ["atacar", "ataco", "lutar", "bater", "golpear", "combate", "espada", "adaga", "magia", "atirar", "flecha", "soco", "matar"]
    is_combat_intent = any(word in req.message.lower() for word in combat_keywords)
    
    active_enemies = [e for e in campaign.get("enemies", []) if e.get("hp", 0) > 0]
    
    # Auto-initiate combat if enemies are already spawned
    is_combat = is_combat_intent or len(active_enemies) > 0
    
    if is_combat and active_enemies:
        combat_triggered = True
        target_enemy = active_enemies[0]
        
        # Build Combat payload
        combat_payload = {
            "player": {
                "name": character["name"],
                "hp": character["hp"],
                "ac": 10 + (character["attributes"]["dexterity"] - 10) // 2,
                "dexterity_modifier": (character["attributes"]["dexterity"] - 10) // 2,
                "attack_bonus": (character["attributes"]["strength"] - 10) // 2 + character["level"],
                "damage_dice": "1d8" if "Wizard" not in character["class"] else "1d4",
                "damage_modifier": (character["attributes"]["strength"] - 10) // 2
            },
            "enemies": [
                {
                    "name": e["name"],
                    "hp": e["hp"],
                    "ac": e.get("ac", 12),
                    "dexterity_modifier": e.get("dexterity_modifier", 1),
                    "attack_bonus": e.get("attack_bonus", 2),
                    "damage_dice": e.get("damage_dice", "1d6"),
                    "damage_modifier": e.get("damage_modifier", 1)
                } for e in active_enemies
            ],
            "target_enemy_index": 0
        }
        
        # Call Combat Service
        async with httpx.AsyncClient(timeout=10.0) as client:
            try:
                r = await client.post(f"{COMBAT_SERVICE_URL}/resolve-turn", json=combat_payload)
                if r.status_code == 200:
                    combat_result = r.json()
                    combat_log = combat_result["log"]
                    new_player_hp = combat_result["player_hp_after"]
                    new_enemies_hp = combat_result["enemies_hp_after"]
                    
                    # Update character HP
                    await client.post(f"{CHARACTER_SERVICE_URL}/character/{player_id}/damage", json={"amount": character["hp"] - new_player_hp})
                    character["hp"] = new_player_hp
                    
                    # Update enemy HP in campaign
                    for idx, enemy in enumerate(active_enemies):
                        if idx < len(new_enemies_hp):
                            new_hp = new_enemies_hp[idx]
                            enemy_damage = enemy["hp"] - new_hp
                            if enemy_damage > 0:
                                await client.post(f"{CAMPAIGN_SERVICE_URL}/campaign/{req.campaign_id}/enemies/{enemy['id']}/damage", json={"amount": enemy_damage})
                    
                    # If player dies, end campaign
                    if new_player_hp <= 0:
                        await client.post(f"{CAMPAIGN_SERVICE_URL}/campaign/{req.campaign_id}/status", json={"status": "FAILED"})
                        campaign["status"] = "FAILED"
                else:
                    raise HTTPException(status_code=500, detail="Combat service failed")
            except Exception as e:
                print(f"Error during combat resolution: {e}")
                # Fallback: log error, don't crash
                combat_log = ["Erro ao tentar resolver combate mecanicamente."]
    elif is_combat:
        combat_log = ["Você se preparou para atacar, mas não encontrou alvos válidos!"]
        combat_triggered = True

    # 4. Query Rules from RAG (ChromaDB)
    rule_context = ""
    if vector_store:
        try:
            results = vector_store.similarity_search(req.message, k=2)
            rule_context = "\n".join([doc.page_content for doc in results])
        except Exception as e:
            print(f"ChromaDB query error: {e}")

    # 5. Build prompt for Gemma 3
    campaign_history = "\n".join(campaign.get("history", [])[-5:]) # Last 5 events
    party_info = f"Nome: {character['name']}, Classe: {character['class']}, Nivel: {character['level']}, HP: {character['hp']}/{character['max_hp']}, Inventário: {', '.join(character['inventory'])}"
    # 3. Handle Combat Mechanics
    active_enemies = [e for e in campaign.get("enemies", []) if e.get("hp", 0) > 0]
    if active_enemies:
        enemies_str = "\n".join([f"- ID: {e['id']} | Nome: {e['name']} | HP: {e['hp']}/{e['max_hp']}" for e in active_enemies])
        party_info += f"\n\nINIMIGOS ATIVOS NO COMBATE:\n{enemies_str}"
    
    prompt = f"""Você é o Mestre de um jogo de RPG de fantasia medieval.
Suas tarefas são narrar os acontecimentos de forma imersiva e detalhada, interpretar os NPCs e aplicar as regras baseadas no contexto.

REGRAS DO SISTEMA:
{rule_context if rule_context else "Use as regras padrão do sistema d20 para julgar as ações."}

ESTADO DA CAMPANHA:
Status: {campaign['status']}
Histórico Recente:
{campaign_history}

GRUPO DE AVENTUREIROS:
{party_info}

AÇÃO DO JOGADOR:
"{req.message}"

Narre a cena a seguir respondendo à ação do jogador em português.
Seja descritivo e reaja diretamente ao resultado mecânico do combate ou do teste se houver.
Mantenha a resposta com no máximo 4 parágrafos.
Se um novo inimigo aparecer utilize as as regras abaixo para determinar seu HP e as demais atributos e inclusão de tags.
Se o jogador perguntar sobre sua ficha de personagem, vida, mana, atributos ou inventário, responda fornecendo as informações claramente baseadas nos dados acima.
É OBRIGATORIO O USO DAS SEGUINTES TAGS:
- Se o jogador receber dano da sua narração, inclua no final da resposta a tag [DANO: X] onde X é o valor do dano. 
- Se o jogador realizar um descanso longo bem-sucedido, inclua a tag [DESCANSO].
- Se o jogador conseguir um novo item (arma, armadura, consumível, etc), inclua a tag [ADD_ITEM: Nome do Item].
- Se o jogador consumir ou perder um item do inventário, inclua a tag [REMOVE_ITEM: Nome do Item].
- Se o jogador utilizar uma habilidade especial ou magia que consome energia, inclua a tag [USO_MANA: X] onde X é o custo de mana (Ex: [USO_MANA: 5]).
- Se você criar novos inimigos, é ESTRITAMENTE OBRIGATÓRIO usar a tag [SPAWN_ENEMY: Nome | MaxHP | Quantidade] (Ex: para criar 3 goblins: [SPAWN_ENEMY: Goblin | 15 | 3]). Se for apenas um, use [SPAWN_ENEMY: Goblin | 15 | 1].
- REGRA DO BESTIÁRIO: Você SÓ TEM PERMISSÃO para criar os seguintes monstros: Goblin, Orc, Esqueleto, Lobo ou Dragão. NÃO crie nenhum outro tipo de inimigo além desses!
- NUNCA invente formatos ou IDs falsos para novos inimigos, o sistema só reconhece a tag!
- Se você mesmo ou o jogador causar dano a um inimigo já existente na sessão, inclua a tag [ENEMY_DANO: ID do Inimigo | Valor do Dano] usando o ID fornecido no contexto (Ex: [ENEMY_DANO: 1234-abcd | 8]).

EXEMPLO DE RESPOSTA ESPERADA (Se inimigos aparecerem):
A caverna é escura e úmida. De repente, você ouve um rosnado alto e três lobos famintos saltam das sombras rosnando na sua direção!
[SPAWN_ENEMY: Lobo | 15 | 3]

DIRETRIZES DE PERGUNTAS E OBSERVAÇÃO:
- Se o jogador perguntar pelos seus próprios status (vida, mana, atributos) ou pelos status dos inimigos, responda fornecendo as informações claramente baseadas nos dados acima.
- Quando o jogador fizer essas perguntas de status ou estiver apenas observando o ambiente, limite suas ações como Mestre. Não avance a trama drasticamente nem inicie novas lutas. Permita apenas descrever o estado físico visível dos oponentes (ex: "O orc está gravemente ferido") e narre eventos bruscos apenas se for uma emboscada surpresa inevitável.


{f"RESULTADO MECÂNICO DO COMBATE: (O combate foi resolvido pelo sistema, apenas narre estes fatos de forma dramática):" if combat_triggered else ""}
{chr(10).join(combat_log) if combat_triggered else ""}
"""

    # 6. Call Ollama
    narrative = ""
    async with httpx.AsyncClient(timeout=120.0) as client:
        try:
            ollama_payload = {
                "model": OLLAMA_MODEL,
                "prompt": prompt,
                "stream": False,
                "options": {
                    "temperature": 0.7
                }
            }
            r = await client.post(f"{OLLAMA_HOST}/api/generate", json=ollama_payload)
            if r.status_code == 200:
                result = r.json()
                raw_narrative = result.get("response", "").strip()
                print(f"RAW NARRATIVE: {raw_narrative}", flush=True)
                # Clean up reasoning tags if present
                narrative = re.sub(r'<think>.*?</think>', '', raw_narrative, flags=re.DOTALL | re.IGNORECASE).strip()
            else:
                narrative = "O mestre de repente ficou em silêncio... (Erro de comunicação com o modelo de linguagem)"
        except Exception as e:
            narrative = f"O mestre sumiu na escuridão da caverna... (Erro: {str(e)})"

    # 6.5 Apply narrative damage if tag is present
    match = re.search(r'\[DANO:\s*(\d+)\]', narrative, re.IGNORECASE)
    if match:
        dm_damage = int(match.group(1))
        narrative = re.sub(r'\[DANO:\s*\d+\]', '', narrative, flags=re.IGNORECASE).strip()
        
        async with httpx.AsyncClient() as client:
            try:
                r = await client.post(f"{CHARACTER_SERVICE_URL}/character/{player_id}/damage", json={"amount": dm_damage})
                if r.status_code == 200:
                    updated_char = r.json()
                    character["hp"] = updated_char["hp"]
                    combat_log.append(f"O personagem sofreu {dm_damage} de dano da narração.")
                    
                    if character["hp"] <= 0:
                        await client.post(f"{CAMPAIGN_SERVICE_URL}/campaign/{req.campaign_id}/status", json={"status": "FAILED"})
                        campaign["status"] = "FAILED"
            except Exception as e:
                print(f"Error applying narrative damage: {e}")

    # 6.6 Apply rest if tag is present
    if re.search(r'\[DESCANSO\]', narrative, re.IGNORECASE):
        narrative = re.sub(r'\[DESCANSO\]', '', narrative, flags=re.IGNORECASE).strip()
        
        async with httpx.AsyncClient() as client:
            try:
                r = await client.post(f"{CHARACTER_SERVICE_URL}/character/{player_id}/rest")
                if r.status_code == 200:
                    updated_char = r.json()
                    character["hp"] = updated_char["hp"]
                    character["mana"] = updated_char.get("mana", 0)
                    combat_log.append("O personagem descansou e recuperou todos os seus pontos de vida e mana.")
            except Exception as e:
                print(f"Error applying rest: {e}")

    # 6.7 Apply item additions/removals
    for match in re.finditer(r'\[ADD_ITEM:\s*(.+?)\]', narrative, re.IGNORECASE):
        item_name = match.group(1).strip()
        narrative = narrative.replace(match.group(0), '')
        async with httpx.AsyncClient() as client:
            try:
                await client.post(f"{CHARACTER_SERVICE_URL}/character/{player_id}/equip", json={"item": item_name})
                combat_log.append(f"Novo item adicionado ao inventário: {item_name}.")
            except Exception as e:
                print(f"Error adding item: {e}")
                
    for match in re.finditer(r'\[REMOVE_ITEM:\s*(.+?)\]', narrative, re.IGNORECASE):
        item_name = match.group(1).strip()
        narrative = narrative.replace(match.group(0), '')
        async with httpx.AsyncClient() as client:
            try:
                await client.post(f"{CHARACTER_SERVICE_URL}/character/{player_id}/remove-item", json={"item": item_name})
                combat_log.append(f"Item consumido/perdido: {item_name}.")
            except Exception as e:
                print(f"Error removing item: {e}")

    # 6.8 Spawn enemies
    spawned_this_turn = set()
    for match in re.finditer(r'\[SPAWN_ENEMY:\s*([a-zA-ZÀ-ÿ0-9\s]+?)\s*(?:[\|,:(\-]+).*?(\d+)(?:\s*(?:[\|,:(\-]+).*?(\d+))?\s*\)?\]', narrative, re.IGNORECASE):
        enemy_name = match.group(1).strip()
        enemy_hp = int(match.group(2))
        amount = int(match.group(3)) if match.group(3) else 1
        narrative = narrative.replace(match.group(0), '')
        
        async with httpx.AsyncClient() as client:
            for i in range(amount):
                display_name = enemy_name if amount == 1 else f"{enemy_name} {i+1}"
                stats = generate_monster_stats(display_name, enemy_hp)
                try:
                    r = await client.post(
                        f"{CAMPAIGN_SERVICE_URL}/campaign/{req.campaign_id}/enemies", 
                        json={"name": display_name, "hp": enemy_hp, **stats}
                    )
                    r.raise_for_status()
                    combat_log.append(f"Um novo inimigo apareceu: {display_name} (HP: {enemy_hp}).")
                    spawned_this_turn.add(enemy_name.lower().strip())
                except Exception as e:
                    error_details = getattr(r, 'text', 'No response body') if 'r' in locals() else 'No response object'
                    print(f"Error spawning enemy: {e} - Details: {error_details}")

    # 6.8.1 Spawn enemies (Fallback for hallucinated format)
    for match in re.finditer(r'\*\*\s*([a-zA-ZÀ-ÿ0-9\s]+?)\s*\(Novo\):\*\*.*?HP:\s*(\d+)', narrative, re.IGNORECASE):
        enemy_name = match.group(1).strip()
        enemy_hp = int(match.group(2))
        narrative = narrative.replace(match.group(0), '')
        
        # Anti-duplication check
        if enemy_name.lower() in spawned_this_turn:
            continue
            
        stats = generate_monster_stats(enemy_name, enemy_hp)
        async with httpx.AsyncClient() as client:
            try:
                r = await client.post(
                    f"{CAMPAIGN_SERVICE_URL}/campaign/{req.campaign_id}/enemies", 
                    json={"name": enemy_name, "hp": enemy_hp, **stats}
                )
                r.raise_for_status()
                combat_log.append(f"Um novo inimigo apareceu: {enemy_name} (HP: {enemy_hp}).")
                spawned_this_turn.add(enemy_name.lower())
            except Exception as e:
                error_details = getattr(r, 'text', 'No response body') if 'r' in locals() else 'No response object'
                print(f"Error spawning enemy (fallback): {e} - Details: {error_details}")

    # 6.9 Damage enemies
    for match in re.finditer(r'\[ENEMY_DANO:\s*([^\|\]]+?)\s*(?:\||,|:|-)\s*[a-zA-Z\s:]*?(\d+)\s*\]', narrative, re.IGNORECASE):
        enemy_id = match.group(1).strip()
        damage_amt = int(match.group(2))
        narrative = narrative.replace(match.group(0), '')
        async with httpx.AsyncClient() as client:
            try:
                r = await client.post(
                    f"{CAMPAIGN_SERVICE_URL}/campaign/{req.campaign_id}/enemies/{enemy_id}/damage", 
                    json={"amount": damage_amt}
                )
                if r.status_code == 200:
                    combat_log.append(f"O inimigo ({enemy_name if 'enemy_name' in locals() else enemy_id}) sofreu {damage_amt} de dano!")
            except Exception as e:
                print(f"Error damaging enemy: {e}")

    # 6.10 Remove enemies (Dead, Fugitive, Captured)
    remove_tags = [
        (r'\[ENEMY_DEAD:\s*([^\]]+?)\]', "morreu e foi removido do combate."),
        (r'\[ENEMY_FUGITIVE:\s*([^\]]+?)\]', "fugiu do combate!"),
        (r'\[ENEMY_CAPTURED:\s*([^\]]+?)\]', "foi capturado!")
    ]
    
    for pattern, log_msg in remove_tags:
        for match in re.finditer(pattern, narrative, re.IGNORECASE):
            enemy_id = match.group(1).strip()
            narrative = narrative.replace(match.group(0), '')
            async with httpx.AsyncClient() as client:
                try:
                    r = await client.delete(
                        f"{CAMPAIGN_SERVICE_URL}/campaign/{req.campaign_id}/enemies/{enemy_id}"
                    )
                    if r.status_code == 200:
                        combat_log.append(f"O inimigo ({enemy_id}) {log_msg}")
                except Exception as e:
                    print(f"Error removing enemy: {e}")

    # 6.11 Consume Mana
    for match in re.finditer(r'\[USO_MANA:\s*(\d+)\]', narrative, re.IGNORECASE):
        mana_amt = int(match.group(1))
        narrative = narrative.replace(match.group(0), '')
        async with httpx.AsyncClient() as client:
            try:
                r = await client.post(
                    f"{CHARACTER_SERVICE_URL}/character/{player_id}/mana", 
                    json={"amount": mana_amt}
                )
                if r.status_code == 200:
                    combat_log.append(f"O personagem gastou {mana_amt} pontos de mana.")
            except Exception as e:
                print(f"Error spending mana: {e}")

    narrative = narrative.strip()

    # 7. Update Campaign History with the result of the action + narrative
    async with httpx.AsyncClient() as client:
        # Save player action
        await client.post(f"{CAMPAIGN_SERVICE_URL}/campaign/{req.campaign_id}/history", json={"event": f"Jogador: {req.message}"})
        # Save combat log if occurred
        for log_line in combat_log:
            await client.post(f"{CAMPAIGN_SERVICE_URL}/campaign/{req.campaign_id}/history", json={"event": f"Mecânica: {log_line}"})
        # Save DM narrative
        await client.post(f"{CAMPAIGN_SERVICE_URL}/campaign/{req.campaign_id}/history", json={"event": f"Mestre: {narrative}"})

    campaign_ended = campaign["status"] == "FAILED"

    return {
        "narrative": narrative,
        "combat_log": combat_log,
        "player_status": {
            "name": character["name"],
            "hp": character["hp"],
            "max_hp": character["max_hp"],
            "level": character["level"]
        },
        "campaign_ended": campaign_ended
    }
