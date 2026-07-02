"use client";

import React from "react";

export default function Header({ campaign, campaignId, handleLoadCampaign }) {
  return (
    <header className="border-b border-amber-600/20 bg-zinc-900/80 backdrop-blur-md px-6 py-4 flex flex-wrap justify-between items-center gap-4 z-10 sticky top-0">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-lg bg-gradient-to-tr from-amber-600 to-yellow-500 flex items-center justify-center shadow-lg shadow-amber-600/10 border border-amber-400/30">
          <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 text-zinc-950" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
          </svg>
        </div>
        <div>
          <h1 className="text-xl font-bold tracking-wider text-transparent bg-clip-text bg-gradient-to-r from-amber-400 via-yellow-200 to-amber-500">
            OpenRPG
          </h1>
          <p className="text-xs text-zinc-500 font-mono">IA-Driven d20 Fantasy Engine</p>
        </div>
      </div>

      {campaign && (
        <div className="flex items-center gap-4 text-sm font-mono">
          <div className="bg-zinc-800 px-3 py-1.5 rounded border border-zinc-700 text-zinc-300 flex items-center gap-2">
            <span className="text-zinc-500">CAMPANHA ID:</span>
            <span className="text-amber-400 font-semibold select-all">{campaignId}</span>
          </div>
          <div className={`px-2.5 py-1.5 rounded font-bold border flex items-center gap-1.5 ${campaign.status === "ACTIVE"
            ? "bg-emerald-950/30 border-emerald-500/30 text-emerald-400"
            : "bg-rose-950/30 border-rose-500/30 text-rose-500 animate-pulse"
            }`}>
            <span className={`w-2 h-2 rounded-full ${campaign.status === "ACTIVE" ? "bg-emerald-500" : "bg-rose-500"}`}></span>
            {campaign.status === "ACTIVE" ? "ATIVA" : "FALHOU"}
          </div>
        </div>
      )}

      {!campaign && (
        <div className="flex gap-2 max-w-sm w-full md:w-auto">
          <input
            type="text"
            placeholder="Digite o ID da Campanha..."
            className="bg-zinc-800 border border-zinc-700 text-sm px-3 py-1.5 rounded focus:outline-none focus:border-amber-500 flex-1 text-zinc-100"
            onKeyDown={(e) => {
              if (e.key === "Enter") handleLoadCampaign(e.target.value);
            }}
          />
          <button
            onClick={(e) => {
              const input = e.target.previousSibling;
              handleLoadCampaign(input.value);
            }}
            className="bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border border-zinc-700 hover:border-zinc-500 text-sm px-3 py-1.5 rounded transition font-medium"
          >
            Carregar
          </button>
        </div>
      )}
    </header>
  );
}
