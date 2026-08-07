import os
import uuid
from typing import List, Optional
from fastapi import FastAPI, HTTPException, status
from pydantic import BaseModel, Field
from motor.motor_asyncio import AsyncIOMotorClient

app = FastAPI(title="OpenRPG Campaign Service")

# MongoDB Connection
MONGO_URI = os.getenv("MONGO_URI", "mongodb://localhost:27017")
client = AsyncIOMotorClient(MONGO_URI)
db = client["openrpg"]
collection = db["campaigns"]

class EnemySchema(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    hp: int
    max_hp: int
    ac: int = 10
    dexterity_modifier: int = 0
    attack_bonus: int = 0
    damage_dice: str = "1d6"
    damage_modifier: int = 0

class CampaignSchema(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    status: str = "ACTIVE"
    history: List[str] = []
    players: List[str] = []
    important_events: List[str] = []
    enemies: List[EnemySchema] = []

    class Config:
        populate_by_name = True
        json_schema_extra = {
            "example": {
                "id": "campaign_001",
                "status": "ACTIVE",
                "history": [
                    "Grupo entrou na floresta",
                    "Encontrou goblins"
                ],
                "players": ["char_001"],
                "important_events": [],
                "enemies": []
            }
        }

class HistoryRequest(BaseModel):
    event: str

class StatusRequest(BaseModel):
    status: str

class PlayerRequest(BaseModel):
    player_id: str

class SpawnEnemyRequest(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    hp: int = Field(ge=1)
    ac: int = 10
    dexterity_modifier: int = 0
    attack_bonus: int = 0
    damage_dice: str = "1d6"
    damage_modifier: int = 0

class DamageEnemyRequest(BaseModel):
    amount: int = Field(ge=0)

@app.post("/campaign", response_model=CampaignSchema, status_code=status.HTTP_201_CREATED)
async def create_campaign(campaign: CampaignSchema):
    # Check if already exists
    existing = await collection.find_one({"_id": campaign.id})
    if existing:
        raise HTTPException(status_code=400, detail="Campaign ID already exists")
    
    camp_dict = campaign.model_dump(by_alias=True)
    camp_dict["_id"] = campaign.id
    
    await collection.insert_one(camp_dict)
    return campaign

@app.get("/campaign/{campaign_id}", response_model=CampaignSchema)
async def get_campaign(campaign_id: str):
    campaign = await collection.find_one({"_id": campaign_id})
    if not campaign:
        raise HTTPException(status_code=404, detail="Campaign not found")
    campaign["id"] = campaign["_id"]
    return campaign

@app.post("/campaign/{campaign_id}/history", response_model=CampaignSchema)
async def add_history(campaign_id: str, req: HistoryRequest):
    campaign = await collection.find_one({"_id": campaign_id})
    if not campaign:
        raise HTTPException(status_code=404, detail="Campaign not found")
        
    await collection.update_one(
        {"_id": campaign_id}, 
        {"$push": {"history": req.event}}
    )
    
    updated = await collection.find_one({"_id": campaign_id})
    updated["id"] = updated["_id"]
    return updated

@app.post("/campaign/{campaign_id}/status", response_model=CampaignSchema)
async def update_status(campaign_id: str, req: StatusRequest):
    campaign = await collection.find_one({"_id": campaign_id})
    if not campaign:
        raise HTTPException(status_code=404, detail="Campaign not found")
        
    await collection.update_one(
        {"_id": campaign_id}, 
        {"$set": {"status": req.status}}
    )
    
    updated = await collection.find_one({"_id": campaign_id})
    updated["id"] = updated["_id"]
    return updated

@app.post("/campaign/{campaign_id}/players", response_model=CampaignSchema)
async def add_player(campaign_id: str, req: PlayerRequest):
    campaign = await collection.find_one({"_id": campaign_id})
    if not campaign:
        raise HTTPException(status_code=404, detail="Campaign not found")
        
    await collection.update_one(
        {"_id": campaign_id}, 
        {"$addToSet": {"players": req.player_id}}
    )
    
    updated = await collection.find_one({"_id": campaign_id})
    updated["id"] = updated["_id"]
    return updated

@app.post("/campaign/{campaign_id}/enemies", response_model=CampaignSchema)
async def spawn_enemy(campaign_id: str, req: SpawnEnemyRequest):
    campaign = await collection.find_one({"_id": campaign_id})
    if not campaign:
        raise HTTPException(status_code=404, detail="Campaign not found")
        
    enemy = EnemySchema(
        name=req.name, 
        hp=req.hp, 
        max_hp=req.hp,
        ac=req.ac,
        dexterity_modifier=req.dexterity_modifier,
        attack_bonus=req.attack_bonus,
        damage_dice=req.damage_dice,
        damage_modifier=req.damage_modifier
    )
    await collection.update_one(
        {"_id": campaign_id},
        {"$push": {"enemies": enemy.model_dump(by_alias=True)}}
    )
    
    updated = await collection.find_one({"_id": campaign_id})
    updated["id"] = updated["_id"]
    return updated

@app.post("/campaign/{campaign_id}/enemies/{enemy_id}/damage", response_model=CampaignSchema)
async def damage_enemy(campaign_id: str, enemy_id: str, req: DamageEnemyRequest):
    campaign = await collection.find_one({"_id": campaign_id})
    if not campaign:
        raise HTTPException(status_code=404, detail="Campaign not found")
        
    enemies = campaign.get("enemies", [])
    found_idx = -1
    for i, e in enumerate(enemies):
        if e["id"] == enemy_id or enemy_id.lower() in e["name"].lower():
            found_idx = i
            break
            
    if found_idx == -1:
        raise HTTPException(status_code=404, detail="Enemy not found")
        
    enemies[found_idx]["hp"] = max(0, enemies[found_idx]["hp"] - req.amount)
    
    if enemies[found_idx]["hp"] <= 0:
        enemies.pop(found_idx)
        
    await collection.update_one(
        {"_id": campaign_id},
        {"$set": {"enemies": enemies}}
    )
    
    updated = await collection.find_one({"_id": campaign_id})
    updated["id"] = updated["_id"]
    return updated

@app.delete("/campaign/{campaign_id}/enemies/{enemy_id}", response_model=CampaignSchema)
async def remove_enemy(campaign_id: str, enemy_id: str):
    campaign = await collection.find_one({"_id": campaign_id})
    if not campaign:
        raise HTTPException(status_code=404, detail="Campaign not found")
        
    enemies = campaign.get("enemies", [])
    found_idx = -1
    for i, e in enumerate(enemies):
        if e["id"] == enemy_id or enemy_id.lower() in e["name"].lower():
            found_idx = i
            break
            
    if found_idx == -1:
        raise HTTPException(status_code=404, detail="Enemy not found")
        
    enemies.pop(found_idx)
        
    await collection.update_one(
        {"_id": campaign_id},
        {"$set": {"enemies": enemies}}
    )
    
    updated = await collection.find_one({"_id": campaign_id})
    updated["id"] = updated["_id"]
    return updated
