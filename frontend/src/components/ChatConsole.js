"use client";

import React from "react";

export default function ChatConsole({
  activeTab,
  setActiveTab,
  campaign,
  messages,
  isAiLoading,
  chatEndRef,
  handleRestart,
  chatInput,
  setChatInput,
  handleSendAction
}) {
  return (
    <section className="flex-1 border-r border-zinc-800 bg-zinc-950 flex flex-col min-w-0">
      {/* Tab Selector */}
      <div className="border-b border-zinc-900 bg-zinc-900/20 px-6 py-2.5 flex justify-between items-center shrink-0">
        <div className="flex gap-4">
          <button
            onClick={() => setActiveTab("chat")}
            className={`text-sm font-semibold tracking-wide border-b-2 px-1 py-1.5 transition ${activeTab === "chat"
              ? "border-amber-500 text-amber-400"
              : "border-transparent text-zinc-400 hover:text-zinc-200"
              }`}
          >
            Console do Mestre
          </button>
          <button
            onClick={() => setActiveTab("logs")}
            className={`text-sm font-semibold tracking-wide border-b-2 px-1 py-1.5 transition ${activeTab === "logs"
              ? "border-amber-500 text-amber-400"
              : "border-transparent text-zinc-400 hover:text-zinc-200"
              }`}
          >
            Histórico Completo ({campaign?.history?.length || 0})
          </button>
        </div>

        <div className="text-xs font-mono text-zinc-500">
          Sistema: ORC License d20 Fantasy
        </div>
      </div>

      {/* Chat Log View */}
      {activeTab === "chat" ? (
        <div className="flex-1 overflow-y-auto p-6 space-y-6 scrollbar-thin">
          {messages.map((msg, index) => {
            if (msg.sender === "dm") {
              return (
                <div key={index} className="flex gap-3 max-w-3xl">
                  <div className="w-8 h-8 rounded bg-amber-950/40 border border-amber-600/30 flex items-center justify-center text-amber-400 text-xs font-bold uppercase shrink-0">
                    DM
                  </div>
                  <div className="bg-zinc-900/60 border border-amber-600/10 rounded-2xl px-5 py-4 text-zinc-200 leading-relaxed font-serif text-md shadow-lg italic whitespace-pre-line">
                    {msg.text}
                  </div>
                </div>
              );
            } else if (msg.sender === "player") {
              return (
                <div key={index} className="flex gap-3 max-w-2xl ml-auto flex-row-reverse">
                  <div className="w-8 h-8 rounded bg-zinc-800 border border-zinc-750 flex items-center justify-center text-zinc-300 text-xs font-bold uppercase shrink-0">
                    PC
                  </div>
                  <div className="bg-zinc-800/80 border border-zinc-700/50 rounded-2xl px-5 py-3.5 text-zinc-100 text-sm shadow-md font-sans">
                    {msg.text}
                  </div>
                </div>
              );
            } else {
              // System mechanic or dice roll
              return (
                <div key={index} className="bg-amber-950/10 border-l-4 border-amber-500/40 text-amber-200/90 px-4 py-3 rounded-r-lg text-xs font-mono max-w-2xl mx-auto shadow-sm">
                  <span className="font-bold mr-1.5">[SISTEMA]</span> {msg.text}
                </div>
              );
            }
          })}

          {isAiLoading && (
            <div className="flex gap-3 max-w-xl">
              <div className="w-8 h-8 rounded bg-amber-950/40 border border-amber-600/30 flex items-center justify-center text-amber-400 text-xs font-bold uppercase shrink-0 animate-pulse">
                DM
              </div>
              <div className="bg-zinc-900/40 border border-amber-650/10 rounded-2xl px-5 py-4 text-zinc-400 flex items-center gap-2 text-sm italic shadow-md">
                <span className="w-1.5 h-1.5 bg-amber-400 rounded-full animate-bounce"></span>
                <span className="w-1.5 h-1.5 bg-amber-400 rounded-full animate-bounce delay-100"></span>
                <span className="w-1.5 h-1.5 bg-amber-400 rounded-full animate-bounce delay-200"></span>
                <span>O Mestre está consultando o destino...</span>
              </div>
            </div>
          )}

          <div ref={chatEndRef} />
        </div>
      ) : (
        /* Complete Log View */
        <div className="flex-1 overflow-y-auto p-6 font-mono text-xs text-zinc-400 space-y-2.5">
          {campaign && campaign.history.map((h, i) => (
            <div key={i} className="border-b border-zinc-900/50 pb-2 flex gap-2">
              <span className="text-zinc-600 shrink-0">[{i + 1}]</span>
              <span className={
                h.startsWith("Jogador:") ? "text-zinc-200" :
                  h.startsWith("Mestre:") ? "text-amber-400/90 font-serif italic text-sm" :
                    h.startsWith("Mecânica:") ? "text-red-400" : "text-zinc-500"
              }>
                {h}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Campaign Failure / Permadeath Block */}
      {campaign?.status === "FAILED" ? (
        <div className="bg-black/95 border-t border-rose-500 p-8 text-center space-y-4 shrink-0">
          <h3 className="text-2xl font-bold text-rose-500 tracking-wider">¡VALHALLA TE ESPERA!</h3>
          <p className="text-sm text-zinc-400 max-w-md mx-auto">
            Seu personagem foi derrotado e seus pontos de vida chegaram a zero. Sob as regras de morte permanente do OpenRPG, a campanha terminou.
          </p>
          <button
            onClick={handleRestart}
            className="bg-rose-700 hover:bg-rose-600 text-rose-100 font-bold px-6 py-2.5 rounded-lg border border-rose-500 transition shadow-lg shadow-rose-900/20"
          >
            Criar Novo Aventureiro
          </button>
        </div>
      ) : (
        /* Chat input form */
        <div className="p-4 border-t border-zinc-900 bg-zinc-900/10 shrink-0">
          {/* Quick-action chips */}
          <div className="flex flex-wrap gap-2 mb-3">
            <button
              onClick={() => setChatInput("Tento atacar o inimigo com minha arma principal!")}
              className="bg-rose-950/30 hover:bg-rose-900/30 border border-rose-500/20 hover:border-rose-500/40 text-rose-400 text-xs px-2.5 py-1 rounded-full font-medium transition"
            >
              ⚔️ Atacar!
            </button>
            <button
              onClick={() => setChatInput("Vasculho a sala em busca de pistas, passagens secretas ou armadilhas.")}
              className="bg-zinc-800/80 hover:bg-zinc-750 border border-zinc-700/50 text-zinc-300 text-xs px-2.5 py-1 rounded-full font-medium transition"
            >
              🔍 Investigar Sala
            </button>
            <button
              onClick={() => setChatInput("Tento conjurar uma magia no inimigo!")}
              className="bg-indigo-950/30 hover:bg-indigo-900/30 border border-indigo-500/20 hover:border-indigo-500/40 text-indigo-400 text-xs px-2.5 py-1 rounded-full font-medium transition"
            >
              ✨ Usar Magia
            </button>
            <button
              onClick={() => setChatInput("Tento fugir ou recuar estrategicamente.")}
              className="bg-amber-950/30 hover:bg-amber-900/30 border border-amber-500/20 hover:border-amber-500/40 text-amber-400 text-xs px-2.5 py-1 rounded-full font-medium transition"
            >
              🏃 Fugir!
            </button>
          </div>

          <form onSubmit={handleSendAction} className="flex gap-2 relative">
            <textarea
              placeholder="Descreva suas ações em português... (Ex: 'Eu saco minha espada longa e avanço devagar')"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSendAction(e);
                }
              }}
              disabled={isAiLoading}
              rows={2}
              className="bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-amber-600 flex-1 text-zinc-200 placeholder-zinc-700 resize-none"
            />
            <button
              type="submit"
              disabled={isAiLoading || !chatInput.trim()}
              className="bg-amber-600 hover:bg-amber-500 disabled:bg-zinc-800 disabled:text-zinc-600 disabled:border-transparent text-zinc-950 font-bold px-6 rounded-xl border border-amber-400/20 hover:border-amber-400/40 transition shrink-0 flex items-center justify-center"
            >
              {isAiLoading ? "Pensando..." : "Agir"}
            </button>
          </form>
        </div>
      )}
    </section>
  );
}
