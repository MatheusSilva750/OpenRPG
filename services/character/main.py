import os
import uuid
from typing import List, Dict, Optional
from fastapi import FastAPI, HTTPException, status
from pydantic import BaseModel, Field
from motor.motor_asyncio import AsyncIOMotorClient

app = FastAPI(title="OpenRPG Character Service")

# MongoDB Connection
MONGO_URI = os.getenv("MONGO_URI", "mongodb://localhost:27017")
client = AsyncIOMotorClient(MONGO_URI)
db = client["openrpg"]
collection = db["characters"]

class Attributes(BaseModel):
    strength: int = Field(default=10, ge=1, le=30)
    dexterity: int = Field(default=10, ge=1, le=30)
    constitution: int = Field(default=10, ge=1, le=30)
    intelligence: int = Field(default=10, ge=1, le=30)
    wisdom: int = Field(default=10, ge=1, le=30)
    charisma: int = Field(default=10, ge=1, le=30)

class CharacterSchema(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    char_class: str = Field(alias="class")
    level: int = 1
    hp: int
    max_hp: int
    mana: int
    max_mana: int
    attributes: Attributes
    skills: List[str] = []
    inventory: List[str] = []

    class Config:
        populate_by_name = True
        json_schema_extra = {
            "example": {
                "name": "Arkan",
                "class": "Wizard",
                "level": 1,
                "hp": 12,
                "max_hp": 12,
                "mana": 20,
                "max_mana": 20,
                "attributes": {
                    "strength": 8,
                    "dexterity": 14,
                    "constitution": 12,
                    "intelligence": 18,
                    "wisdom": 15,
                    "charisma": 10
                },
                "skills": ["magic_missile", "shield"],
                "inventory": ["spellbook", "dagger"]
            }
        }

class DamageRequest(BaseModel):
    amount: int = Field(ge=0)

class ManaRequest(BaseModel):
    amount: int = Field(ge=0)

class LevelUpRequest(BaseModel):
    attribute_to_increase: Optional[str] = None

class EquipRequest(BaseModel):
    item: str = Field(min_length=1, max_length=100)

@app.post("/character", response_model=CharacterSchema, status_code=status.HTTP_201_CREATED)
async def create_character(char: CharacterSchema):
    # Check if character already exists
    existing = await collection.find_one({"_id": char.id})
    if existing:
        raise HTTPException(status_code=400, detail="Character ID already exists")
    
    char_dict = char.model_dump(by_alias=True)
    char_dict["_id"] = char.id
    
    await collection.insert_one(char_dict)
    return char

@app.get("/character/{char_id}", response_model=CharacterSchema)
async def get_character(char_id: str):
    char = await collection.find_one({"_id": char_id})
    if not char:
        raise HTTPException(status_code=404, detail="Character not found")
    # map _id back to id
    char["id"] = char["_id"]
    return char

@app.post("/character/{char_id}/damage", response_model=CharacterSchema)
async def apply_damage(char_id: str, req: DamageRequest):
    char = await collection.find_one({"_id": char_id})
    if not char:
        raise HTTPException(status_code=404, detail="Character not found")
    
    # Calculate new HP
    new_hp = max(0, min(char["max_hp"], char["hp"] - req.amount))
    
    await collection.update_one({"_id": char_id}, {"$set": {"hp": new_hp}})
    char["hp"] = new_hp
    char["id"] = char["_id"]
    return char

@app.post("/character/{char_id}/mana", response_model=CharacterSchema)
async def spend_mana(char_id: str, req: ManaRequest):
    char = await collection.find_one({"_id": char_id})
    if not char:
        raise HTTPException(status_code=404, detail="Character not found")
    
    # Calculate new Mana
    new_mana = max(0, char.get("mana", 0) - req.amount)
    
    await collection.update_one({"_id": char_id}, {"$set": {"mana": new_mana}})
    char["mana"] = new_mana
    char["id"] = char["_id"]
    return char

@app.post("/character/{char_id}/rest", response_model=CharacterSchema)
async def rest_character(char_id: str):
    char = await collection.find_one({"_id": char_id})
    if not char:
        raise HTTPException(status_code=404, detail="Character not found")
    
    # Fully restore HP and Mana
    updates = {
        "hp": char["max_hp"],
        "mana": char.get("max_mana", 0)
    }
    await collection.update_one({"_id": char_id}, {"$set": updates})
    
    char["hp"] = updates["hp"]
    char["mana"] = updates["mana"]
    char["id"] = char["_id"]
    return char

@app.post("/character/{char_id}/level-up", response_model=CharacterSchema)
async def level_up(char_id: str, req: LevelUpRequest):
    char = await collection.find_one({"_id": char_id})
    if not char:
        raise HTTPException(status_code=404, detail="Character not found")
    
    new_level = char["level"] + 1
    # Simple rule: gain some HP and Mana on level up
    hp_gain = 6 + (char["attributes"]["constitution"] - 10) // 2
    hp_gain = max(1, hp_gain)
    
    mana_gain = 5 + (char["attributes"]["intelligence"] - 10) // 2
    mana_gain = max(1, mana_gain)
    
    new_max_hp = char["max_hp"] + hp_gain
    new_max_mana = char["max_mana"] + mana_gain
    
    updates = {
        "level": new_level,
        "max_hp": new_max_hp,
        "hp": new_max_hp, # fully heal
        "max_mana": new_max_mana,
        "mana": new_max_mana
    }
    
    if req.attribute_to_increase:
        attr = req.attribute_to_increase.lower()
        if attr in char["attributes"]:
            updates[f"attributes.{attr}"] = char["attributes"][attr] + 1
            
    await collection.update_one({"_id": char_id}, {"$set": updates})
    
    updated_char = await collection.find_one({"_id": char_id})
    updated_char["id"] = updated_char["_id"]
    return updated_char

@app.post("/character/{char_id}/equip", response_model=CharacterSchema)
async def equip_item(char_id: str, req: EquipRequest):
    char = await collection.find_one({"_id": char_id})
    if not char:
        raise HTTPException(status_code=404, detail="Character not found")
        
    await collection.update_one({"_id": char_id}, {"$push": {"inventory": req.item}})
    
    updated_char = await collection.find_one({"_id": char_id})
    updated_char["id"] = updated_char["_id"]
    return updated_char

@app.post("/character/{char_id}/remove-item", response_model=CharacterSchema)
async def remove_item(char_id: str, req: EquipRequest):
    char = await collection.find_one({"_id": char_id})
    if not char:
        raise HTTPException(status_code=404, detail="Character not found")
        
    inventory = char.get("inventory", [])
    # Find exact match or case-insensitive match
    item_to_remove = req.item.lower()
    
    found_idx = -1
    for i, item in enumerate(inventory):
        if item.lower() == item_to_remove:
            found_idx = i
            break
            
    if found_idx != -1:
        inventory.pop(found_idx)
        await collection.update_one({"_id": char_id}, {"$set": {"inventory": inventory}})
        
    updated_char = await collection.find_one({"_id": char_id})
    updated_char["id"] = updated_char["_id"]
    return updated_char
