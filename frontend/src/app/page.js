"use client";

import React, { useState, useEffect, useRef } from "react";
import Header from "../components/Header";
import ErrorToast from "../components/ErrorToast";
import CharacterCreator from "../components/CharacterCreator";
import CharacterSheet from "../components/CharacterSheet";
import ChatConsole from "../components/ChatConsole";
import EnemiesPanel from "../components/EnemiesPanel";
import { getModifier } from "../utils";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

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
      const charRes = await fetch(`${API_BASE}/api/character`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newChar),
      });
      if (!charRes.ok) throw new Error("Erro ao criar personagem no servidor.");
      const savedChar = await charRes.json();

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

      if (data.combat_log && data.combat_log.length > 0) {
        data.combat_log.forEach((logLine) => {
          setMessages((prev) => [...prev, { sender: "system", text: logLine }]);
        });
      }

      setMessages((prev) => [...prev, { sender: "dm", text: data.narrative }]);

      if (data.player_status) {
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

  // Reset/Restart game
  const handleRestart = () => {
    setCharacter(null);
    setCampaign(null);
    setCampaignId("");
    setMessages([]);
    setAppError("");
  };

  return (
    <div className="flex-1 bg-zinc-950 text-zinc-100 flex flex-col font-sans select-none antialiased min-h-screen">
      <Header 
        campaign={campaign} 
        campaignId={campaignId} 
        handleLoadCampaign={handleLoadCampaign} 
      />

      <main className="flex-1 flex overflow-hidden relative">
        <ErrorToast message={appError} onClose={() => setAppError("")} />

        {!character && (
          <CharacterCreator 
            charName={charName}
            setCharName={setCharName}
            charClass={charClass}
            setCharClass={setCharClass}
            attributes={attributes}
            pointsPool={pointsPool}
            handleAttrChange={handleAttrChange}
            handleCreateCharacter={handleCreateCharacter}
          />
        )}

        {character && (
          <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
            <CharacterSheet 
              character={character}
              handleLevelUp={handleLevelUp}
              handleEquipItem={handleEquipItem}
              newItem={newItem}
              setNewItem={setNewItem}
              isEquipping={isEquipping}
            />

            <ChatConsole 
              activeTab={activeTab}
              setActiveTab={setActiveTab}
              campaign={campaign}
              messages={messages}
              isAiLoading={isAiLoading}
              chatEndRef={chatEndRef}
              handleRestart={handleRestart}
              chatInput={chatInput}
              setChatInput={setChatInput}
              handleSendAction={handleSendAction}
            />

            <EnemiesPanel campaign={campaign} />
          </div>
        )}
      </main>
    </div>
  );
}
