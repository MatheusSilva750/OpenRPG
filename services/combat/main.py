import random
import re
from typing import Dict, List, Optional
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

app = FastAPI(title="OpenRPG Combat Service")

DICE_PATTERN = re.compile(r"^(\d+)d(\d+)(?:([+-])(\d+))?$")
MAX_DICE = 100
MAX_DICE_SIDES = 1_000

class DiceRollRequest(BaseModel):
    dice_string: str = Field(default="1d20+0", min_length=3, max_length=20)

class InitiativeRequest(BaseModel):
    dex_modifier: int

class AttackRequest(BaseModel):
    attack_bonus: int
    target_ac: int

class DamageRequest(BaseModel):
    damage_dice: str = Field(default="1d8", min_length=3, max_length=20)
    ability_modifier: int

class Combatant(BaseModel):
    name: str
    hp: int = Field(ge=0)
    ac: int = Field(ge=0)
    dexterity_modifier: int
    attack_bonus: int
    damage_dice: str = "1d8"
    damage_modifier: int

class ResolveTurnRequest(BaseModel):
    player: Combatant
    enemies: List[Combatant]
    target_enemy_index: int = Field(default=0, ge=0)

def roll_dice_parsed(dice_str: str) -> tuple[int, List[int]]:
    """Helper to parse and roll dice like 1d20+3 or 2d6-1"""
    # Regex to match XdY(+/-)Z
    match = DICE_PATTERN.fullmatch(dice_str.replace(" ", ""))
    if not match:
        raise ValueError("Invalid dice string format. Use e.g. '1d20+3' or '2d6'")
        
    num_dice = int(match.group(1))
    dice_sides = int(match.group(2))
    if not 1 <= num_dice <= MAX_DICE or not 2 <= dice_sides <= MAX_DICE_SIDES:
        raise ValueError(
            f"Dice must be between 1d2 and {MAX_DICE}d{MAX_DICE_SIDES}"
        )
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
    enemies = req.enemies
    target_index = req.target_enemy_index
    
    # 1. Roll Initiative
    p_init = random.randint(1, 20) + p.dexterity_modifier
    log.append(f"Iniciativa: {p.name} rola {p_init}.")
    
    combatants = [(p_init, p, "player", -1)]
    for i, e in enumerate(enemies):
        if e.hp <= 0: continue # Skip already dead enemies
        e_init = random.randint(1, 20) + e.dexterity_modifier
        log.append(f"Iniciativa: {e.name} rola {e_init}.")
        combatants.append((e_init, e, "enemy", i))
        
    # Order of combatants descending
    combatants.sort(key=lambda x: x[0], reverse=True)
        
    combat_ended = False
    
    for init_roll, attacker, role, enemy_idx in combatants:
        if combat_ended or attacker.hp <= 0:
            continue
            
        if role == "player":
            # Find target
            if target_index < len(enemies) and enemies[target_index].hp > 0:
                defender = enemies[target_index]
            else:
                # Find first alive
                alive = [e for e in enemies if e.hp > 0]
                if not alive:
                    combat_ended = True
                    break
                defender = alive[0]
        else:
            defender = p
            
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
                if role == "enemy":
                    combat_ended = True
                else:
                    if all(e.hp <= 0 for e in enemies):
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
        "enemies_hp_after": [e.hp for e in enemies],
        "combat_ended": combat_ended
    }
