import random
import re
from typing import Dict, List, Optional
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

app = FastAPI(title="OpenRPG Combat Service")

class DiceRollRequest(BaseModel):
    dice_string: str = Field(default="1d20+0") # e.g. "1d20+3", "2d6+4", "1d8"

class InitiativeRequest(BaseModel):
    dex_modifier: int

class AttackRequest(BaseModel):
    attack_bonus: int
    target_ac: int

class DamageRequest(BaseModel):
    damage_dice: str = Field(default="1d8") # e.g. "1d8" or "2d6"
    ability_modifier: int

class Combatant(BaseModel):
    name: str
    hp: int
    ac: int
    dexterity_modifier: int
    attack_bonus: int
    damage_dice: str = "1d8"
    damage_modifier: int

class ResolveTurnRequest(BaseModel):
    player: Combatant
    enemy: Combatant

def roll_dice_parsed(dice_str: str) -> tuple[int, List[int]]:
    """Helper to parse and roll dice like 1d20+3 or 2d6-1"""
    # Regex to match XdY(+/-)Z
    match = re.match(r'^(\d+)d(\d+)(?:([+-])(\d+))?$', dice_str.replace(" ", ""))
    if not match:
        raise ValueError("Invalid dice string format. Use e.g. '1d20+3' or '2d6'")
        
    num_dice = int(match.group(1))
    dice_sides = int(match.group(2))
    sign = match.group(3)
    modifier = int(match.group(4)) if match.group(4) else 0
    
    rolls = [random.randint(1, dice_sides) for _ in range(num_dice)]
    total = sum(rolls)
    
    if sign == '+':
        total += modifier
    elif sign == '-':
        total -= modifier
        
    return total, rolls

@app.post("/roll/dice")
def roll_dice(req: DiceRollRequest):
    try:
        total, rolls = roll_dice_parsed(req.dice_string)
        return {
            "dice_string": req.dice_string,
            "rolls": rolls,
            "total": total
        }
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

@app.post("/roll/initiative")
def roll_initiative(req: InitiativeRequest):
    d20_roll = random.randint(1, 20)
    total = d20_roll + req.dex_modifier
    return {
        "d20_roll": d20_roll,
        "modifier": req.dex_modifier,
        "total": total
    }

@app.post("/roll/attack")
def roll_attack(req: AttackRequest):
    d20_roll = random.randint(1, 20)
    total = d20_roll + req.attack_bonus
    hit = total >= req.target_ac
    is_critical_hit = d20_roll == 20
    is_critical_miss = d20_roll == 1
    
    # critical hit always hits, critical miss always misses
    if is_critical_hit:
        hit = True
    elif is_critical_miss:
        hit = False
        
    return {
        "d20_roll": d20_roll,
        "modifier": req.attack_bonus,
        "total": total,
        "target_ac": req.target_ac,
        "hit": hit,
        "is_critical_hit": is_critical_hit,
        "is_critical_miss": is_critical_miss
    }

@app.post("/roll/damage")
def roll_damage(req: DamageRequest):
    try:
        total, rolls = roll_dice_parsed(req.damage_dice)
        final_total = max(1, total + req.ability_modifier) # Minimum damage is 1
        return {
            "rolls": rolls,
            "modifier": req.ability_modifier,
            "total": final_total
        }
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

@app.post("/resolve-turn")
def resolve_turn(req: ResolveTurnRequest):
    log = []
    p = req.player
    e = req.enemy
    
    # 1. Roll Initiative
    p_init = random.randint(1, 20) + p.dexterity_modifier
    e_init = random.randint(1, 20) + e.dexterity_modifier
    
    log.append(f"Iniciativa: {p.name} rola {p_init}, {e.name} rola {e_init}.")
    
    # Order of combatants
    if p_init >= e_init:
        order = [(p, e, "player"), (e, p, "enemy")]
    else:
        order = [(e, p, "enemy"), (p, e, "player")]
        
    combat_ended = False
    
    for attacker, defender, role in order:
        if combat_ended:
            break
            
        # Roll Attack
        d20_roll = random.randint(1, 20)
        attack_total = d20_roll + attacker.attack_bonus
        
        is_crit = d20_roll == 20
        is_fumble = d20_roll == 1
        
        hit = (attack_total >= defender.ac or is_crit) and not is_fumble
        
        log_entry = f"{attacker.name} ataca {defender.name} (d20: {d20_roll} + {attacker.attack_bonus} = {attack_total} vs CA {defender.ac}): "
        
        if hit:
            # Roll Damage
            dmg_total, dmg_rolls = roll_dice_parsed(attacker.damage_dice)
            
            # Double damage on critical hit
            if is_crit:
                dmg_total *= 2
                log_entry += "¡ACERTO CRÍTICO! "
            else:
                log_entry += "ACERTOU. "
                
            dmg_final = max(1, dmg_total + attacker.damage_modifier)
            defender.hp = max(0, defender.hp - dmg_final)
            log_entry += f"Dano: {dmg_final} ({attacker.damage_dice} = {dmg_rolls} + mod {attacker.damage_modifier}). {defender.name} fica com {defender.hp} HP."
            
            if defender.hp <= 0:
                log_entry += f" {defender.name} foi derrotado!"
                combat_ended = True
        else:
            if is_fumble:
                log_entry += "¡ERRO CRÍTICO!"
            else:
                log_entry += "ERROU."
                
        log.append(log_entry)
        
    return {
        "log": log,
        "player_hp_after": p.hp,
        "enemy_hp_after": e.hp,
        "combat_ended": combat_ended
    }
