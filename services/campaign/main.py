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

class CampaignSchema(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    status: str = "ACTIVE"
    history: List[str] = []
    players: List[str] = []
    important_events: List[str] = []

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
                "important_events": []
            }
        }

class HistoryRequest(BaseModel):
    event: str

class StatusRequest(BaseModel):
    status: str

class PlayerRequest(BaseModel):
    player_id: str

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
