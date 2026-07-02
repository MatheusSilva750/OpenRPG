"use client";

import React from "react";
import { formatMod } from "../utils";

export default function CharacterCreator({
  charName,
  setCharName,
  charClass,
  setCharClass,
  attributes,
  pointsPool,
  handleAttrChange,
  handleCreateCharacter
}) {
  return (
    <div className="flex-1 flex items-center justify-center p-6 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-zinc-900 via-zinc-950 to-black overflow-y-auto">
      <div className="bg-zinc-900/60 border border-amber-600/20 rounded-2xl p-8 max-w-2xl w-full shadow-2xl backdrop-blur-md">
        <div className="text-center mb-8">
          <h2 className="text-3xl font-extrabold text-amber-400 tracking-wide">CRIE SEU AVENTUREIRO</h2>
          <p className="text-sm text-zinc-400 mt-2">Escolha sua classe e distribua seus pontos de atributo para começar.</p>
        </div>

        <form onSubmit={handleCreateCharacter} className="space-y-8">
          {/* Name and Class */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-xs font-semibold text-zinc-400 tracking-wider uppercase mb-2">Nome do Personagem</label>
              <input
                type="text"
                required
                placeholder="Ex: Arkan, o Ousado"
                value={charName}
                onChange={(e) => setCharName(e.target.value)}
                className="w-full bg-zinc-950/80 border border-zinc-700/60 rounded-lg px-4 py-3 focus:outline-none focus:border-amber-500 text-zinc-100 placeholder-zinc-600 transition"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-400 tracking-wider uppercase mb-2">Classe</label>
              <select
                value={charClass}
                onChange={(e) => setCharClass(e.target.value)}
                className="w-full bg-zinc-950/80 border border-zinc-700/60 rounded-lg px-4 py-3 focus:outline-none focus:border-amber-500 text-zinc-100 transition"
              >
                <option value="Guerreiro">Guerreiro (Foco em Força e Defesa)</option>
                <option value="Mago">Mago (Foco em Magia e Sabedoria)</option>
                <option value="Ladino">Ladino (Foco em Agilidade e Furtividade)</option>
                <option value="Clérigo">Clérigo (Foco em Cura e Fé)</option>
              </select>
            </div>
          </div>

          {/* Attribute Pool and Selector */}
          <div className="border-t border-zinc-800/80 pt-6">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-md font-bold text-zinc-200">Pontos de Atributos</h3>
              <div className="bg-amber-950/40 border border-amber-600/30 px-3 py-1 rounded-full text-xs text-amber-400 font-mono">
                Restam: <span className="font-bold">{pointsPool}</span> pontos
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {Object.keys(attributes).map((attr) => (
                <div key={attr} className="bg-zinc-950/40 border border-zinc-800/80 rounded-lg p-3 flex items-center justify-between">
                  <div>
                    <span className="capitalize text-sm font-semibold text-zinc-300 block">{attr === "strength" ? "Força (STR)" : attr === "dexterity" ? "Destreza (DEX)" : attr === "constitution" ? "Constituição (CON)" : attr === "intelligence" ? "Inteligência (INT)" : attr === "wisdom" ? "Sabedoria (WIS)" : "Carisma (CHA)"}</span>
                    <span className="text-xs text-zinc-500 font-mono">Modificador: {formatMod(attributes[attr])}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => handleAttrChange(attr, -1)}
                      disabled={attributes[attr] <= 8}
                      className="w-8 h-8 rounded bg-zinc-900 border border-zinc-800 hover:border-zinc-600 disabled:opacity-40 disabled:hover:border-zinc-800 text-zinc-400 hover:text-zinc-200 flex items-center justify-center font-bold text-lg select-none"
                    >
                      -
                    </button>
                    <span className="text-md font-mono font-bold w-6 text-center">{attributes[attr]}</span>
                    <button
                      type="button"
                      onClick={() => handleAttrChange(attr, 1)}
                      disabled={attributes[attr] >= 18 || pointsPool <= 0}
                      className="w-8 h-8 rounded bg-zinc-900 border border-zinc-800 hover:border-zinc-600 disabled:opacity-40 disabled:hover:border-zinc-800 text-zinc-400 hover:text-zinc-200 flex items-center justify-center font-bold text-lg select-none"
                    >
                      +
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Submit button */}
          <div className="pt-4 border-t border-zinc-800/80">
            <button
              type="submit"
              className="w-full bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-500 hover:to-yellow-500 text-zinc-950 font-bold py-4 rounded-xl shadow-lg shadow-amber-600/10 hover:shadow-amber-500/20 border border-amber-400/30 transition duration-300 transform active:scale-[0.98]"
            >
              Iniciar Jornada Fantástica
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
