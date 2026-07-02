"use client";

import React from "react";

export default function EnemiesPanel({ campaign }) {
  return (
    <section className="w-full lg:w-72 bg-zinc-900/20 overflow-y-auto p-6 flex flex-col gap-6 shrink-0 border-t lg:border-t-0 border-zinc-800">
      {/* Active Enemies */}
      {campaign?.enemies && campaign.enemies.filter(e => e.hp > 0).length > 0 && (
        <div>
          <h4 className="text-xs font-bold text-rose-500 uppercase tracking-wider mb-4 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse"></span>
            Inimigos no Combate
          </h4>
          <div className="space-y-3">
            {campaign.enemies.filter(e => e.hp > 0).map(enemy => (
              <div key={enemy.id} className="bg-rose-950/20 border border-rose-900/50 p-3 rounded-lg">
                <div className="flex justify-between items-center mb-1.5">
                  <span className="font-bold text-sm text-zinc-200">{enemy.name}</span>
                  <span className="text-xs font-mono text-rose-400">{enemy.hp}/{enemy.max_hp} HP</span>
                </div>
                <div className="w-full bg-zinc-950 rounded-full h-1.5 border border-zinc-800 overflow-hidden">
                  <div 
                    className="bg-rose-600 h-full transition-all duration-500 ease-out" 
                    style={{ width: `${Math.max(0, Math.min(100, (enemy.hp / enemy.max_hp) * 100))}%` }}
                  ></div>
                </div>
                <div className="text-[9px] text-zinc-600 mt-1.5 font-mono text-right">
                  ID: {enemy.id.split('-')[0]}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
