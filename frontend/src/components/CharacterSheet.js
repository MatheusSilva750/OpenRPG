"use client";

import React from "react";
import { formatMod } from "../utils";

export default function CharacterSheet({
  character,
  handleLevelUp,
  handleEquipItem,
  newItem,
  setNewItem,
  isEquipping
}) {
  return (
    <section className="w-full lg:w-80 border-r border-zinc-800 bg-zinc-900/40 overflow-y-auto flex flex-col shrink-0">
      {/* Profile Card */}
      <div className="p-6 border-b border-zinc-800/80 bg-gradient-to-b from-zinc-900/60 to-transparent">
        <div className="flex items-center gap-4 mb-4">
          <div className="w-14 h-14 rounded-xl bg-amber-950/50 border-2 border-amber-500/40 flex items-center justify-center shadow-lg text-amber-400">
            <span className="text-2xl font-bold uppercase">{character.name.charAt(0)}</span>
          </div>
          <div>
            <h3 className="font-bold text-lg text-zinc-100">{character.name}</h3>
            <p className="text-xs text-amber-500 font-medium">Nível {character.level} - {character.class}</p>
          </div>
        </div>

        {/* HP and Mana bars */}
        <div className="space-y-3">
          <div>
            <div className="flex justify-between text-xs font-semibold mb-1 text-zinc-400">
              <span>PONTOS DE VIDA (HP)</span>
              <span className="text-rose-400 font-mono">{character.hp} / {character.max_hp}</span>
            </div>
            <div className="w-full bg-zinc-950 rounded-full h-3.5 border border-zinc-800 p-0.5 overflow-hidden">
              <div
                className="bg-gradient-to-r from-rose-700 to-rose-500 h-full rounded-full transition-all duration-300"
                style={{ width: `${Math.max(0, Math.min(100, (character.hp / character.max_hp) * 100))}%` }}
              ></div>
            </div>
          </div>

          {character.max_mana > 0 && (
            <div>
              <div className="flex justify-between text-xs font-semibold mb-1 text-zinc-400">
                <span>MANA</span>
                <span className="text-sky-400 font-mono">{character.mana} / {character.max_mana}</span>
              </div>
              <div className="w-full bg-zinc-950 rounded-full h-3.5 border border-zinc-800 p-0.5 overflow-hidden">
                <div
                  className="bg-gradient-to-r from-sky-700 to-sky-500 h-full rounded-full transition-all duration-300"
                  style={{ width: `${(character.mana / character.max_mana) * 100}%` }}
                ></div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Attributes grid */}
      <div className="p-6 border-b border-zinc-800/80">
        <h4 className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-4">Atributos</h4>
        <div className="grid grid-cols-2 gap-3">
          {Object.entries(character.attributes).map(([attr, val]) => (
            <div key={attr} className="bg-zinc-950/50 border border-zinc-850 p-2.5 rounded-lg text-center relative group">
              <span className="text-[10px] text-zinc-500 block uppercase font-mono tracking-wider">
                {attr === "strength" ? "FOR (STR)" : attr === "dexterity" ? "DES (DEX)" : attr === "constitution" ? "CON" : attr === "intelligence" ? "INT" : attr === "wisdom" ? "SAB (WIS)" : "CAR (CHA)"}
              </span>
              <span className="text-lg font-bold font-mono text-zinc-200 block">{val}</span>
              <span className="inline-block px-1.5 py-0.5 bg-amber-950/40 border border-amber-600/30 text-[10px] text-amber-400 font-bold rounded-md font-mono mt-1">
                {formatMod(val)}
              </span>

              {/* Subir Nível Quick Button */}
              <button
                onClick={() => handleLevelUp(attr)}
                title={`Evoluir ${attr}`}
                className="absolute -top-1.5 -right-1.5 bg-amber-500 hover:bg-yellow-400 text-zinc-950 w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shadow-md opacity-0 group-hover:opacity-100 transition duration-200 border border-yellow-300"
              >
                +
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Spells & Special Skills */}
      <div className="p-6 border-b border-zinc-800/80">
        <h4 className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-3">Habilidades / Magias</h4>
        <div className="flex flex-wrap gap-1.5">
          {character.skills && character.skills.map((skill) => (
            <span key={skill} className="bg-purple-950/20 border border-purple-500/20 text-purple-400 text-xs px-2.5 py-1 rounded font-medium">
              {skill}
            </span>
          ))}
          {(!character.skills || character.skills.length === 0) && (
            <span className="text-xs text-zinc-600 italic">Sem habilidades especiais.</span>
          )}
        </div>
      </div>

      {/* Inventory */}
      <div className="p-6 flex-1 flex flex-col min-h-[200px]">
        <h4 className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-3">Inventário / Equipamentos</h4>
        <div className="flex-1 overflow-y-auto max-h-48 space-y-2 mb-4 pr-1">
          {character.inventory && character.inventory.map((item, i) => (
            <div key={i} className="flex items-center gap-2 bg-zinc-950/30 border border-zinc-800/60 px-3 py-2 rounded text-xs text-zinc-300 font-mono">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5 text-amber-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
              </svg>
              {item}
            </div>
          ))}
          {(!character.inventory || character.inventory.length === 0) && (
            <span className="text-xs text-zinc-600 italic block text-center py-4">Mochila vazia.</span>
          )}
        </div>

        {/* Add Item form */}
        <form onSubmit={handleEquipItem} className="flex gap-2">
          <input
            type="text"
            required
            placeholder="Adicionar item..."
            value={newItem}
            onChange={(e) => setNewItem(e.target.value)}
            disabled={isEquipping}
            className="bg-zinc-950 border border-zinc-800 text-xs px-3 py-2 rounded focus:outline-none focus:border-amber-600 flex-1 text-zinc-200 placeholder-zinc-700"
          />
          <button
            type="submit"
            disabled={isEquipping || !newItem.trim()}
            className="bg-zinc-850 hover:bg-zinc-800 border border-zinc-700 hover:border-zinc-600 text-zinc-300 text-xs px-3 py-2 rounded transition font-bold"
          >
            Equipar
          </button>
        </form>
      </div>

    </section>
  );
}
