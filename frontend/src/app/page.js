"use client";

import React, { useState, useEffect, useRef } from "react";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

// Helper to calculate modifiers
const getModifier = (value) => Math.floor((value - 10) / 2);
const formatMod = (value) => {
  const mod = getModifier(value);
  return mod >= 0 ? `+${mod}` : `${mod}`;
};

export default function Home() {
  // Campaign & Character States
  const [campaignId, setCampaignId] = useState("");
  const [character, setCharacter] = useState(null);
  const [campaign, setCampaign] = useState(null);

  // Chat States
  const [chatInput, setChatInput] = useState("");
  const [messages, setMessages] = useState([]);
  const [isAiLoading, setIsAiLoading] = useState(false);

  // Character Creation Form States
  const [charName, setCharName] = useState("");
  const [charClass, setCharClass] = useState("Guerreiro");
  const [attributes, setAttributes] = useState({
    strength: 10,
    dexterity: 10,
    constitution: 10,
    intelligence: 10,
    wisdom: 10,
    charisma: 10,
  });
  const [pointsPool, setPointsPool] = useState(25); // Point buy pool

  // Equipment Input State
  const [newItem, setNewItem] = useState("");
  const [isEquipping, setIsEquipping] = useState(false);

  // Dice Roller States
  const [customDice, setCustomDice] = useState("1d20+0");
  const [lastRoll, setLastRoll] = useState(null);
  const [isRolling, setIsRolling] = useState(false);
  const [rollHistory, setRollHistory] = useState([]);

  // UI General States
  const [appError, setAppError] = useState("");
  const [activeTab, setActiveTab] = useState("chat"); // 'chat' or 'logs'
  const chatEndRef = useRef(null);

  // Auto scroll chat
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isAiLoading]);

  // Load existing campaign if campaignId is entered
  const handleLoadCampaign = async (id) => {
    if (!id.trim()) return;
    setAppError("");
    try {
      const response = await fetch(`${API_BASE}/api/campaign/${id}`);
      if (!response.ok) {
        throw new Error("Campanha não encontrada. Verifique o ID.");
      }
      const data = await response.json();
      setCampaign(data);
      setCampaignId(id);

      // Load messages from campaign history
      const formattedMsgs = data.history.map((h) => {
        if (h.startsWith("Jogador: ")) {
          return { sender: "player", text: h.replace("Jogador: ", "") };
        } else if (h.startsWith("Mestre: ")) {
          return { sender: "dm", text: h.replace("Mestre: ", "") };
        } else if (h.startsWith("Mecânica: ")) {
          return { sender: "system", text: h.replace("Mecânica: ", "") };
        }
        return { sender: "system", text: h };
      });
      setMessages(formattedMsgs);

      // Fetch first player character if exists
      if (data.players && data.players.length > 0) {
        const charRes = await fetch(`${API_BASE}/api/character/${data.players[0]}`);
        if (charRes.ok) {
          const charData = await charRes.json();
          // Rename 'class' back to Portuguese mapping if needed, but we can just use charData
          setCharacter(charData);
        }
      }
    } catch (err) {
      setAppError(err.message);
    }
  };

  // Adjust point buy attributes
  const handleAttrChange = (attr, delta) => {
    const currentValue = attributes[attr];
    const newValue = currentValue + delta;
    if (newValue < 8 || newValue > 18) return;

    // Calculate cost based on pathfinder point buy rules simplified:
    // 8-13: 1 point per increase
    // 14-15: 2 points per increase
    // 16-17: 3 points per increase
    // 18: 4 points per increase
    // Let's do a simplified point cost: 1 point per attribute point for simplicity.
    const pointCost = delta;
    if (pointsPool - pointCost < 0 && delta > 0) return;

    setAttributes({
      ...attributes,
      [attr]: newValue,
    });
    setPointsPool(pointsPool - pointCost);
  };

  // Character creation submission
  const handleCreateCharacter = async (e) => {
    e.preventDefault();
    if (!charName.trim()) {
      setAppError("Por favor, digite o nome do personagem.");
      return;
    }
    setAppError("");

    // Determine base health and mana based on class
    let baseHp = 10;
    let baseMana = 0;
    const conMod = getModifier(attributes.constitution);
    const intMod = getModifier(attributes.intelligence);
    const wisMod = getModifier(attributes.wisdom);

    if (charClass === "Guerreiro") {
      baseHp = 32 + conMod;
      baseMana = 0;
    } else if (charClass === "Mago") {
      baseHp = 26 + conMod;
      baseMana = 15 + intMod;
    } else if (charClass === "Ladino") {
      baseHp = 28 + conMod;
      baseMana = 0;
    } else if (charClass === "Clérigo") {
      baseHp = 23 + conMod;
      baseMana = 10 + wisMod;
    }

    baseHp = Math.max(1, baseHp);
    baseMana = Math.max(0, baseMana);

    const charId = `char_${Math.random().toString(36).substr(2, 9)}`;
    const newChar = {
      id: charId,
      name: charName,
      class: charClass,
      level: 1,
      hp: baseHp,
      max_hp: baseHp,
      mana: baseMana,
      max_mana: baseMana,
      attributes: attributes,
      skills: charClass === "Mago" ? ["Mísseis Mágicos", "Escudo"] : charClass === "Clérigo" ? ["Curar Ferimentos", "Luz"] : charClass === "Guerreiro" ? ["Ataque Poderoso"] : ["Ataque Furtivo"],
      inventory: charClass === "Mago" ? ["Cajado", "Grimório"] : charClass === "Guerreiro" ? ["Espada Longa", "Escudo de Madeira"] : charClass === "Ladino" ? ["Adaga", "Ferramentas de Ladrão"] : ["Massa de Combate", "Símbolo Sagrado"],
    };

    try {
      // 1. Create character
      const charRes = await fetch(`${API_BASE}/api/character`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newChar),
      });
      if (!charRes.ok) throw new Error("Erro ao criar personagem no servidor.");
      const savedChar = await charRes.json();

      // 2. Create campaign
      const newCampaignId = `camp_${Math.random().toString(36).substr(2, 6)}`;
      const campaignPayload = {
        id: newCampaignId,
        status: "ACTIVE",
        players: [charId],
        history: [`Mestre: Bem-vindo a uma nova aventura, ${charName}! Você está na Taverna do Dragão Adormecido quando um mercador entra gritando sobre um ataque de Goblins nas estradas ao norte... O que você faz?`],
        important_events: [],
      };

      const campRes = await fetch(`${API_BASE}/api/campaign`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(campaignPayload),
      });
      if (!campRes.ok) throw new Error("Erro ao iniciar campanha no servidor.");
      const savedCamp = await campRes.json();

      setCharacter(savedChar);
      setCampaign(savedCamp);
      setCampaignId(newCampaignId);
      setMessages([{ sender: "dm", text: campaignPayload.history[0].replace("Mestre: ", "") }]);
    } catch (err) {
      setAppError(err.message);
    }
  };

  // Send action to AI Dungeon Master
  const handleSendAction = async (e) => {
    if (e) e.preventDefault();
    if (!chatInput.trim() || isAiLoading) return;

    const playerAction = chatInput;
    setChatInput("");
    setMessages((prev) => [...prev, { sender: "player", text: playerAction }]);
    setIsAiLoading(true);
    setAppError("");

    try {
      const chatRes = await fetch(`${API_BASE}/api/ai-dm/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          campaign_id: campaignId,
          message: playerAction,
        }),
      });

      if (!chatRes.ok) {
        throw new Error("Erro ao enviar ação para o Mestre. Tente novamente.");
      }

      const data = await chatRes.json();

      // Display combat logs if generated
      if (data.combat_log && data.combat_log.length > 0) {
        data.combat_log.forEach((logLine) => {
          setMessages((prev) => [...prev, { sender: "system", text: logLine }]);
        });
      }

      // Display DM narrative
      setMessages((prev) => [...prev, { sender: "dm", text: data.narrative }]);

      // Update character sheet if returned
      if (data.player_status) {
        // Fetch fresh character details to ensure inventory and attributes are up to date
        const charRes = await fetch(`${API_BASE}/api/character/${character.id}`);
        if (charRes.ok) {
          const freshChar = await charRes.json();
          setCharacter(freshChar);
        } else {
          setCharacter((prev) => ({
            ...prev,
            hp: data.player_status.hp,
            max_hp: data.player_status.max_hp,
            level: data.player_status.level,
          }));
        }
      }

      // Update campaign details
      const campRes = await fetch(`${API_BASE}/api/campaign/${campaignId}`);
      if (campRes.ok) {
        const freshCamp = await campRes.json();
        setCampaign(freshCamp);
      }
    } catch (err) {
      setAppError(err.message);
      setMessages((prev) => [
        ...prev,
        { sender: "system", text: `Erro: O Mestre perdeu a conexão com o mundo. (${err.message})` },
      ]);
    } finally {
      setIsAiLoading(false);
    }
  };

  // Equip new item
  const handleEquipItem = async (e) => {
    e.preventDefault();
    if (!newItem.trim() || isEquipping) return;
    setIsEquipping(true);
    setAppError("");

    try {
      const res = await fetch(`${API_BASE}/api/character/${character.id}/equip`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ item: newItem }),
      });
      if (!res.ok) throw new Error("Erro ao equipar item.");
      const updatedChar = await res.json();
      setCharacter(updatedChar);

      // Add custom system message
      setMessages((prev) => [...prev, { sender: "system", text: `Você equipou: ${newItem}` }]);
      setNewItem("");
    } catch (err) {
      setAppError(err.message);
    } finally {
      setIsEquipping(false);
    }
  };

  // Level Up character
  const handleLevelUp = async (attr) => {
    setAppError("");
    try {
      const res = await fetch(`${API_BASE}/api/character/${character.id}/level-up`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ attribute_to_increase: attr }),
      });
      if (!res.ok) throw new Error("Erro ao subir de nível.");
      const updatedChar = await res.json();
      setCharacter(updatedChar);

      setMessages((prev) => [
        ...prev,
        { sender: "system", text: `¡SUBIU DE NÍVEL! Agora você está no nível ${updatedChar.level}. Atributo ${attr} aumentado.` }
      ]);
    } catch (err) {
      setAppError(err.message);
    }
  };

  // Dice roll handler
  const handleRollDice = async (diceStr) => {
    setIsRolling(true);
    setAppError("");

    // Play a CSS animation shake
    setTimeout(async () => {
      try {
        const res = await fetch(`${API_BASE}/api/combat/roll/dice`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ dice_string: diceStr }),
        });
        if (!res.ok) throw new Error("Formato de dado inválido.");
        const data = await res.json();
        setLastRoll(data);
        setRollHistory((prev) => [data, ...prev].slice(0, 10));

        // Output result to chat as system notice
        setMessages((prev) => [
          ...prev,
          { sender: "system", text: `Rolagem manual: ${diceStr} -> Rolou ${JSON.stringify(data.rolls)}. Total: ${data.total}` }
        ]);
      } catch (err) {
        setAppError(err.message);
      } finally {
        setIsRolling(false);
      }
    }, 400);
  };

  // Reset/Restart game
  const handleRestart = () => {
    setCharacter(null);
    setCampaign(null);
    setCampaignId("");
    setMessages([]);
    setRollHistory([]);
    setLastRoll(null);
    setAppError("");
  };

  return (
    <div className="flex-1 bg-zinc-950 text-zinc-100 flex flex-col font-sans select-none antialiased min-h-screen">
      {/* Header */}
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

      {/* Main Content Area */}
      <main className="flex-1 flex overflow-hidden relative">

        {/* Error alert toast */}
        {appError && (
          <div className="absolute top-4 left-1/2 transform -translate-x-1/2 bg-rose-900/95 border border-rose-500 text-rose-100 px-4 py-3 rounded-lg shadow-xl z-50 flex items-center gap-3 text-sm max-w-lg">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
            <p>{appError}</p>
            <button onClick={() => setAppError("")} className="text-rose-300 hover:text-rose-100 font-bold ml-auto pl-2">&times;</button>
          </div>
        )}

        {!character && (
          /* Character Creator Screen */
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
        )}

        {character && (
          /* Active Game Screen split into panels */
          <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">

            {/* Left Panel: Character Sheet */}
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

            {/* Middle Column: Chat Console */}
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
                          handleSendAction();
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

            {/* Right Column: Dice Roller */}
            <section className="w-full lg:w-72 bg-zinc-900/20 overflow-y-auto p-6 flex flex-col gap-6 shrink-0 border-t lg:border-t-0 border-zinc-800">

              <div>
                <h4 className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-4">Rolador de Dados</h4>

                {/* Dice grid */}
                <div className="grid grid-cols-3 gap-2.5 mb-5">
                  {[4, 6, 8, 10, 12, 20].map((sides) => (
                    <button
                      key={sides}
                      onClick={() => handleRollDice(`1d${sides}+0`)}
                      disabled={isRolling}
                      className={`relative bg-gradient-to-br from-zinc-900 to-zinc-950 border border-zinc-800 hover:border-amber-500/40 p-3 rounded-lg text-center transition ${isRolling ? "animate-pulse" : "hover:-translate-y-0.5 active:translate-y-0"
                        }`}
                    >
                      <div className="text-amber-500/80 font-bold text-md font-mono">D{sides}</div>
                      <span className="text-[10px] text-zinc-500">Rolar</span>
                    </button>
                  ))}
                </div>

                {/* Custom roll */}
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="2d6+4"
                    value={customDice}
                    onChange={(e) => setCustomDice(e.target.value)}
                    disabled={isRolling}
                    className="bg-zinc-950 border border-zinc-800 text-xs px-3 py-2 rounded focus:outline-none focus:border-amber-600 flex-1 text-zinc-200 placeholder-zinc-700 font-mono"
                  />
                  <button
                    onClick={() => handleRollDice(customDice)}
                    disabled={isRolling || !customDice.trim()}
                    className="bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 hover:border-zinc-500 text-zinc-300 text-xs px-3 py-2 rounded transition font-bold"
                  >
                    Rolar
                  </button>
                </div>
              </div>

              {/* Last roll result card */}
              {lastRoll && (
                <div className="bg-zinc-950/60 border border-amber-600/20 p-4 rounded-xl shadow-lg relative overflow-hidden">
                  <div className="absolute top-0 right-0 w-16 h-16 bg-amber-600/5 rounded-bl-full pointer-events-none flex items-center justify-center font-mono font-bold text-amber-500/10 text-4xl">
                    d
                  </div>
                  <h5 className="text-[10px] text-zinc-500 font-mono uppercase tracking-wider mb-1">Última Rolagem</h5>
                  <div className="text-sm font-bold text-amber-400 mb-1">{lastRoll.dice_string}</div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-3xl font-extrabold text-zinc-100 font-mono tracking-tight">{lastRoll.total}</span>
                    <span className="text-xs text-zinc-500 font-mono">Dados: {JSON.stringify(lastRoll.rolls)}</span>
                  </div>
                </div>
              )}

              {/* History of rolls */}
              <div className="flex-1 flex flex-col min-h-[150px]">
                <h5 className="text-[10px] text-zinc-500 font-mono uppercase tracking-wider mb-2">Histórico de Rolagens</h5>
                <div className="flex-1 overflow-y-auto max-h-40 space-y-1.5 pr-1 font-mono text-[11px]">
                  {rollHistory.map((roll, i) => (
                    <div key={i} className="flex justify-between items-center text-zinc-400 py-1 border-b border-zinc-900/50">
                      <span>{roll.dice_string}</span>
                      <span className="font-bold text-amber-500">{roll.total} <span className="text-[9px] text-zinc-600 font-normal">({JSON.stringify(roll.rolls)})</span></span>
                    </div>
                  ))}
                  {rollHistory.length === 0 && (
                    <span className="text-zinc-650 italic text-[11px] text-center block py-4">Nenhum dado rolado ainda.</span>
                  )}
                </div>
              </div>

            </section>

          </div>
        )}
      </main>
    </div>
  );
}
