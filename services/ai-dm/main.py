import os
import re
import asyncio
from typing import List, Optional, Dict, Any
from fastapi import FastAPI, HTTPException, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import httpx
from motor.motor_asyncio import AsyncIOMotorClient
from langchain_community.vectorstores import Chroma
from langchain_community.embeddings import OllamaEmbeddings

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
        
        print(f"Model '{OLLAMA_MODEL}' not found. Pulling in background...")
        model_pull_status = "pulling"
        pull_response = await client.post(
            f"{OLLAMA_HOST}/api/pull",
            json={"name": OLLAMA_MODEL, "stream": False}
        )
        if pull_response.status_code == 200:
            print(f"Model '{OLLAMA_MODEL}' pulled successfully.")
            model_pull_status = "ready"
        else:
            model_pull_status = "failed"
            print(f"Failed to pull model: {pull_response.text}")
    except Exception as e:
        print(f"Error pulling model: {e}")
        model_pull_status = "failed"
    finally:
        await client.aclose()

def initialize_vector_store():
    global vector_store
    try:
        rulebook_path = "rulebook.txt"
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
    campaign_id: str
    message: str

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
        except Exception as e:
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
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Failed to reach Character Service: {str(e)}")

    # 3. Detect and Resolve Combat if action is an attack
    combat_triggered = False
    combat_log = []
    
    # Simple keyword detection for combat
    combat_keywords = ["atacar", "ataco", "lutar", "bater", "golpear", "combate", "espada", "adaga", "magia"]
    is_combat = any(word in req.message.lower() for word in combat_keywords)
    
    if is_combat:
        combat_triggered = True
        # Generate a simple monster for the encounter
        # We can dynamically vary monsters later; for now, let's use a Goblin
        monster_list = [
            {"name": "Goblin", "hp": 8, "ac": 12, "dexterity_modifier": 2, "attack_bonus": 2, "damage_dice": "1d6", "damage_modifier": 1},
            {"name": "Orc", "hp": 15, "ac": 13, "dexterity_modifier": 1, "attack_bonus": 3, "damage_dice": "1d8", "damage_modifier": 2},
            {"name": "Esqueleto", "hp": 10, "ac": 11, "dexterity_modifier": 1, "attack_bonus": 2, "damage_dice": "1d6", "damage_modifier": 1}
        ]
        import random
        monster_data = random.choice(monster_list)
        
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
            "enemy": monster_data
        }
        
        # Call Combat Service
        async with httpx.AsyncClient(timeout=10.0) as client:
            try:
                r = await client.post(f"{COMBAT_SERVICE_URL}/resolve-turn", json=combat_payload)
                if r.status_code == 200:
                    combat_result = r.json()
                    combat_log = combat_result["log"]
                    new_player_hp = combat_result["player_hp_after"]
                    
                    # Update character HP
                    await client.post(f"{CHARACTER_SERVICE_URL}/character/{player_id}/damage", json={"amount": character["hp"] - new_player_hp})
                    character["hp"] = new_player_hp
                    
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

{f"RESULTADO MECÂNICO DO COMBATE: (O combate foi resolvido pelo sistema, apenas narre estes fatos de forma dramática):" if combat_triggered else ""}
{chr(10).join(combat_log) if combat_triggered else ""}

Narre a cena a seguir respondendo à ação do jogador em português.
Seja descritivo e reaja diretamente ao resultado mecânico do combate ou do teste se houver.
Mantenha a resposta com no máximo 4 parágrafos.
IMPORTANTE: 
- Se o jogador receber dano da sua narração, inclua no final da resposta a tag [DANO: X] onde X é o valor do dano. 
- Se o jogador realizar um descanso longo bem-sucedido, inclua a tag [DESCANSO].
- Se o jogador conseguir um novo item (arma, armadura, consumível, etc), inclua a tag [ADD_ITEM: Nome do Item].
- Se o jogador consumir ou perder um item do inventário, inclua a tag [REMOVE_ITEM: Nome do Item].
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
