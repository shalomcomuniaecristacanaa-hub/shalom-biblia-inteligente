import { useEffect, useMemo, useState } from "react";
import { onMessage, postMessage } from "@spresenter/plugin-sdk/ui";

type Verse = { id: string; reference: string; text: string; group: string; background: string; theme: string; book?: string };
type Output = { index: number; name?: string };
type Layer = { index: number; name?: string };
type SendDefaults = { coverOutput: string; coverLayer: string; backgroundOutput: string; backgroundLayer: string; contentOutput: string; contentLayer: string };
const blankSendDefaults = (): SendDefaults => ({coverOutput:"0",coverLayer:"0",backgroundOutput:"0",backgroundLayer:"1",contentOutput:"0",contentLayer:"0"});
type ConnectionSettings = { grandmaIp: string; vmixIp: string; vmixPort: string | number };
type ManagedDevice = { id: string; name: string; kind: "vmix" | "agent" | "other"; host: string; port: number; healthPath: string; enabled: boolean; lastStatus?: "online" | "offline" | "unknown"; lastCheckedAt?: string; lastError?: string };
type LightingGroup = { id: string; name: string; intensity: number; color: string; movement: string; colorBehavior: string; speed: number; strobe: number; grandmaGroup?: string; grandmaPositionPreset?: string; grandmaPresets?: Record<string,string> };
type LightingScene = { id: string; name: string; preset: string; transition: number; groups: LightingGroup[] };
const defaultLightingGroups = (): LightingGroup[] => [
  { id: "front", name: "Par LED frente", grandmaGroup: "2", intensity: 100, color: "#ffffff", movement: "fixed", colorBehavior: "static", speed: 30, strobe: 0 },
  { id: "back", name: "Par LED contra", grandmaGroup: "1", intensity: 70, color: "#2878ff", movement: "fixed", colorBehavior: "static", speed: 30, strobe: 0 },
  { id: "moving", name: "Moving", grandmaGroup: "3", intensity: 50, color: "#8b35e8", movement: "sweep", colorBehavior: "static", speed: 45, strobe: 0 },
  { id: "wash", name: "Wash Calegari", grandmaGroup: "8", intensity: 80, color: "#15d6dc", movement: "fixed", colorBehavior: "static", speed: 45, strobe: 0 }
];
const lightingPresets = [
  { id: "wave", name: "Onda LED", description: "Cores percorrem os LEDs em sequência", movement: "fixed", colorBehavior: "wave", color: "#168cff" },
  { id: "rainbow", name: "Ciclo de cores", description: "Alternância contínua de cores", movement: "fixed", colorBehavior: "rainbow", color: "#8b35e8" },
  { id: "flash", name: "Piscas", description: "Pulsos rápidos de luz", movement: "fixed", colorBehavior: "static", color: "#ffffff", strobe: 65 },
  { id: "pulse", name: "Pulso suave", description: "Intensidade aumenta e diminui", movement: "fixed", colorBehavior: "pulse", color: "#2878ff" },
  { id: "sweep", name: "Varredura", description: "Movimento lateral dos moving heads", movement: "sweep", colorBehavior: "static", color: "#8b35e8" },
  { id: "circle", name: "Movimento circular", description: "Movimento circular dos moving heads", movement: "circle", colorBehavior: "static", color: "#15d6dc" },
  { id: "chase", name: "Perseguição", description: "Grupos acendem em sequência", movement: "fixed", colorBehavior: "chase", color: "#ffb02e" },
  { id: "warm", name: "Culto / Palavra", description: "Luz quente e estável", movement: "fixed", colorBehavior: "static", color: "#ffbd72" }
];

const blankConnections = (): ConnectionSettings => ({ grandmaIp: "", vmixIp: "", vmixPort: "8088" });
type EventSchedule = { id: string; name: string; date: string; time: string; coverGuid: string; song: string; youtubeUrl?: string; grandmaCommand: string; vmixFunction: string; startStream: boolean; enabled: boolean; automationStatus?: "scheduled" | "running" | "paused" | "completed"; pauseReason?: string; stepResults?: Record<string, { status: string; error?: string }>; };
const blankSchedule = (): EventSchedule => ({ id: "", name: "", date: "", time: "", coverGuid: "", song: "", youtubeUrl: "", grandmaCommand: "", vmixFunction: "", startStream: false, enabled: true });
const blank = (): Verse => ({ id: "", reference: "", text: "", group: "Geral", background: "", theme: "", book: "" });
function sectionBody(section: any): string {
  const value = section?.text ?? section?.content ?? section?.lyrics ?? section?.value ?? "";
  if (Array.isArray(value)) return value.map(item => typeof item === "string" ? item : String(item?.text ?? "")).filter(Boolean).join("\\n");
  return typeof value === "string" ? value : "";
}

export function App() {
  const [verses, setVerses] = useState<Verse[]>([]);
  const [outputs, setOutputs] = useState<Output[]>([]);
  const [layers, setLayers] = useState<Layer[]>([]);
  const [verse, setVerse] = useState<Verse>(blank());
  const [editing, setEditing] = useState(false);
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("Todas");
  const [output, setOutput] = useState("0");
  const [contentLayer, setContentLayer] = useState("0");
  const [backgroundLayer, setBackgroundLayer] = useState("1");
  const [captureLayer, setCaptureLayer] = useState("0");
  const [sendDefaults, setSendDefaults] = useState<SendDefaults>(blankSendDefaults());
  const [tab, setTab] = useState<"dashboard" | "scheduler" | "live" | "library" | "favorites" | "add" | "settings" | "lighting" | "categoryImages">("dashboard");
  const [bibleReference, setBibleReference] = useState("");
  const [bibleVersion, setBibleVersion] = useState("nvi");
  const bibleVersions = [
    { id: "nvi", name: "NVI — Nova Versão Internacional" },
    { id: "nvt", name: "NVT — Nova Versão Transformadora" },
    { id: "ntlh", name: "NTLH — Nova Tradução na Linguagem de Hoje" },
    { id: "acf", name: "ACF — Almeida Corrigida Fiel" },
    { id: "aa", name: "AA — Almeida Atualizada" },
    { id: "blivre", name: "BLivre — Bíblia Livre" },
    { id: "alm1911", name: "ALM1911 — Almeida 1911" },
    { id: "ol", name: "OL — O Livro" },
    { id: "mens", name: "MENS — A Mensagem" },
    { id: "as21", name: "AS21 — Almeida Século 21" }
  ];
  const [bibleResult, setBibleResult] = useState<any | null>(null);
  const [bibleQueue, setBibleQueue] = useState<Array<{id:string;reference:string;text:string;book:string;version:string}>>([]);
  const [bibleStatus, setBibleStatus] = useState("");
  const [songQuery, setSongQuery] = useState("");
  const [songs, setSongs] = useState<any[]>([]);
  const [songSearchSource, setSongSearchSource] = useState<"local" | "online" | "">("");
  const [songSearchStatus, setSongSearchStatus] = useState("");
  const [songSections, setSongSections] = useState<Record<string, any[]>>({});
  const [songPlaylist, setSongPlaylist] = useState<any[]>([]);
  const [activePlaylistSong, setActivePlaylistSong] = useState<string>("");
  const [messageText, setMessageText] = useState("");
  const [pptFileName, setPptFileName] = useState("");
  const [pptStatus, setPptStatus] = useState("Auxiliar do PowerPoint não conectado");
  const [pptConnected, setPptConnected] = useState(false);
  const [pptRunning, setPptRunning] = useState(false);
  const [pptSlide, setPptSlide] = useState(0);
  const [pptTotal, setPptTotal] = useState(0);
  const [pptGoto, setPptGoto] = useState("1");
  const [pptBusy, setPptBusy] = useState(false);
  const [searchingSongs, setSearchingSongs] = useState(false);
  const [libraryAssets, setLibraryAssets] = useState<any[]>([]);
  const [selectedBackgroundGuid, setSelectedBackgroundGuid] = useState("");
  const [songBackgroundSelections, setSongBackgroundSelections] = useState<Record<string, string>>({});
  const [backgroundPickerSongId, setBackgroundPickerSongId] = useState("");
  const [lastSentBackgroundAsset, setLastSentBackgroundAsset] = useState<any | null>(null);
  const [lastSentSongSection, setLastSentSongSection] = useState<{ guid: string; index: number } | null>(null);
  const [libraryType, setLibraryType] = useState("all");
  const [loadingLibrary, setLoadingLibrary] = useState(false);
  const [notice, setNotice] = useState("");
  const [youtubeEmbedUrl, setYoutubeEmbedUrl] = useState("");
  const [youtubePlaybackStatus, setYoutubePlaybackStatus] = useState("Aguardando reprodução");
  const [busy, setBusy] = useState(false);
  const [contextVerse, setContextVerse] = useState<string | null>(null);
  const [groupBackgrounds, setGroupBackgrounds] = useState({ Ceia: "", Palavra: "", "Dízimo": "", Ofertas: "" });
  const [backgroundCategory, setBackgroundCategory] = useState("Palavra");
  const [eventSchedules, setEventSchedules] = useState<EventSchedule[]>([]);
  const [scheduleDraft, setScheduleDraft] = useState<EventSchedule>(blankSchedule());
  const [editingSchedule, setEditingSchedule] = useState(false);
  const [clockNow, setClockNow] = useState(Date.now());
  const [connectionSettings, setConnectionSettings] = useState<ConnectionSettings>(blankConnections());
  const [managedDevices, setManagedDevices] = useState<ManagedDevice[]>([]);
  const [deviceDraft, setDeviceDraft] = useState({ name: "", kind: "other" as ManagedDevice["kind"], host: "", port: "17843", healthPath: "/health" });
  const [grandmaTelnet, setGrandmaTelnet] = useState({ username: "", password: "" });
  const [grandmaTelnetPort, setGrandmaTelnetPort] = useState("30000");
  const [grandmaBridgeStatus, setGrandmaBridgeStatus] = useState("Ponte local não testada");
  const [vmixStatus, setVmixStatus] = useState("Não testado");
  const [grandmaCommand, setGrandmaCommand] = useState("List Group Thru 10");
  const [grandmaResponse, setGrandmaResponse] = useState("");
  const [grandmaCatalog, setGrandmaCatalog] = useState<{name:string;response:string}[]>([]);
  const [grandmaSequenceNumber, setGrandmaSequenceNumber] = useState("90");
  const [grandmaSceneName, setGrandmaSceneName] = useState("Nova cena Shalom");
  const [grandmaPresetType, setGrandmaPresetType] = useState("4");
  const [grandmaPresetNumber, setGrandmaPresetNumber] = useState("1");
  const [grandmaSavePreset, setGrandmaSavePreset] = useState(false);
  const [grandmaCatalogLoading, setGrandmaCatalogLoading] = useState(false);
  const [grandmaSequences, setGrandmaSequences] = useState<{number:string;name:string}[]>([]);
  const [grandmaSequencesLoading, setGrandmaSequencesLoading] = useState(false);
  const [grandmaSequencesStatus, setGrandmaSequencesStatus] = useState("");
  const [grandmaSelectedLightingSceneId, setGrandmaSelectedLightingSceneId] = useState("");
  const [grandmaPendingLightingSceneId, setGrandmaPendingLightingSceneId] = useState("");
  const [grandmaImportedXmlName, setGrandmaImportedXmlName] = useState("");
  const [grandmaImportedObjects, setGrandmaImportedObjects] = useState<{kind:string;name:string;number:string;detail?:string}[]>([]);
  const [grandmaImportStatus, setGrandmaImportStatus] = useState("");
  const bridgeRequest = async (path: string, body?: unknown) => {
    const response = await fetch("http://127.0.0.1:17842" + path, {
      method: body === undefined ? "GET" : "POST",
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Falha na ponte local");
    return result;
  };
  const configureGrandmaBridge = async () => {
    try {
      if (!connectionSettings.grandmaIp.trim()) throw new Error("Informe o IP da GrandMA2.");
      const port = Number(grandmaTelnetPort);
      if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Informe uma porta Telnet válida.");
      await bridgeRequest("/configure", { host: connectionSettings.grandmaIp.trim(), port, username: grandmaTelnet.username.trim() || "administrator", password: grandmaTelnet.password });
      setGrandmaBridgeStatus("Credenciais configuradas na ponte local (em memória).");
      setNotice("Configuração Telnet enviada à ponte local.");
    } catch (e) { setGrandmaBridgeStatus(e instanceof Error ? e.message : String(e)); }
  };
  const testGrandmaBridge = async () => {
    try {
      const result = await bridgeRequest("/connect", {});
      setGrandmaBridgeStatus(result.loggedIn ? "Conectada e autenticada" : "Socket conectado; autenticação ainda não confirmada");
    } catch (e) { setGrandmaBridgeStatus(e instanceof Error ? e.message : String(e)); }
  };
  const sendGrandmaCommand = async () => {
    try {
      const result = await bridgeRequest("/command", { command: grandmaCommand });
      setGrandmaResponse(String(result.response || ""));
      setGrandmaBridgeStatus("Comando enviado; resposta recebida.");
    } catch (e) { setGrandmaBridgeStatus(e instanceof Error ? e.message : String(e)); }
  };

  const readGrandmaSequences = async () => {
    setGrandmaSequencesLoading(true);
    setGrandmaSequencesStatus("Consultando List Sequence na GrandMA2...");
    try {
      const result = await bridgeRequest("/command", {command:"List Sequence"});
      const raw = String(result.response || "").trim();
      if (/NO OBJECTS FOUND|NO OBJECTS|nenhum objeto/i.test(raw)) {
        setGrandmaSequences([]);
        setGrandmaSequencesStatus("A GrandMA2 respondeu que não há sequences cadastradas.");
        return;
      }
      const found = new Map<string,string>();
      for (const line of raw.split(/\r?\n/)) {
        const patterns = [
          /^\s*(?:Sequence\s+)?(\d{1,4})\s+(?:["“](.+?)["”]|(.+?))\s*$/i,
          /^\s*Sequence\s+(\d{1,4})\s*$/i
        ];
        for (const pattern of patterns) {
          const match = line.match(pattern);
          if (match) {
            const number = match[1];
            const name = String(match[2] || match[3] || ("Sequence " + number)).trim();
            found.set(number, name);
            break;
          }
        }
      }
      const list = [...found.entries()].map(([number,name])=>({number,name})).sort((a,b)=>Number(a.number)-Number(b.number));
      setGrandmaSequences(list);
      setGrandmaSequencesStatus(list.length
        ? list.length + " sequences encontradas. Selecione uma para preencher o comando do evento."
        : "A resposta chegou, mas o formato não permitiu identificar os números. Veja a resposta completa nas Configurações → Biblioteca da GrandMA2.");
      setGrandmaResponse(raw);
    } catch (error) {
      setGrandmaSequencesStatus(error instanceof Error ? error.message : String(error));
    } finally {
      setGrandmaSequencesLoading(false);
    }
  };

  const readGrandmaCatalog = async () => {
    const presetTypes = [
      {id:1,name:"Dimmer"},{id:2,name:"Position"},{id:3,name:"Gobo"},{id:4,name:"Color"},
      {id:5,name:"Beam"},{id:6,name:"Focus"},{id:7,name:"Shapers"},{id:8,name:"Video"},
      {id:9,name:"Control"},{id:10,name:"Sound"},{id:11,name:"Media"},{id:12,name:"3D"}
    ];
    const queries = [
      {name:"Grupos",command:"List Group"},
      ...presetTypes.map(p=>({name:"Presets · "+p.id+" · "+p.name,command:"List Preset "+p.id})),
      {name:"Sequências / cenas",command:"List Sequence"},
      {name:"Macros",command:"List Macro"}
    ];
    const results: {name:string;response:string}[] = [];
    setGrandmaCatalogLoading(true);
    try {
      setGrandmaBridgeStatus("Lendo grupos, 12 tipos de preset, sequências e macros...");
      for (const item of queries) {
        const result = await bridgeRequest("/command", {command:item.command});
        const raw = String(result.response || "").trim();
        const empty = /NO OBJECTS FOUND|NO OBJECTS|nenhum objeto/i.test(raw);
        results.push({name:item.name,response:empty ? "Nenhum objeto cadastrado nesta categoria.\n\n"+raw : raw || "A mesa não retornou linhas para esta consulta."});
        setGrandmaCatalog([...results]);
      }
      setGrandmaBridgeStatus("Leitura concluída: "+results.length+" consultas. Categorias vazias foram identificadas separadamente.");
    } catch (e) {
      setGrandmaCatalog(results);
      setGrandmaBridgeStatus(e instanceof Error ? e.message : String(e));
    } finally { setGrandmaCatalogLoading(false); }
  };
  const createGrandmaScene = async () => {
    const n = Number(grandmaSequenceNumber);
    const pn = Number(grandmaPresetNumber);
    const pt = Number(grandmaPresetType);
    const cleanName = grandmaSceneName.trim();
    if (!Number.isInteger(n) || n < 1 || n > 9999 || !cleanName || /["\r\n]/.test(cleanName)) {
      setGrandmaBridgeStatus("Informe número de Sequence válido e nome sem aspas/quebras de linha."); return;
    }
    if (grandmaSavePreset && (!Number.isInteger(pn) || pn < 1 || pn > 9999 || !Number.isInteger(pt) || pt < 1 || pt > 12)) {
      setGrandmaBridgeStatus("Informe tipo e número de preset válidos."); return;
    }
    try {
      setGrandmaBridgeStatus("Verificando se os números escolhidos estão livres...");
      const sequenceCheck = await bridgeRequest("/command", {command:"List Sequence "+n});
      const sequenceText = String(sequenceCheck.response || "");
      if (!/NO OBJECTS FOUND|NO OBJECTS|nenhum objeto/i.test(sequenceText)) {
        setGrandmaBridgeStatus("A Sequence "+n+" já existe ou não foi possível confirmar que está livre. Nada foi gravado.");
        setGrandmaResponse(sequenceText); return;
      }
      if (grandmaSavePreset) {
        const presetCheck = await bridgeRequest("/command", {command:"List Preset "+pt+"."+pn});
        const presetText = String(presetCheck.response || "");
        if (!/NO OBJECTS FOUND|NO OBJECTS|nenhum objeto/i.test(presetText)) {
          setGrandmaBridgeStatus("O preset "+pt+"."+pn+" já existe ou não foi possível confirmar que está livre. Nada foi gravado.");
          setGrandmaResponse(presetText); return;
        }
      }
      const presetNote = grandmaSavePreset ? "\nTambém será criado o preset "+pt+"."+pn+"." : "";
      if (!window.confirm("Ação de gravação:\n• Salvar valores atuais do Programmer como Cue 1 da Sequence "+n+".\n• Nome: "+cleanName+"."+presetNote+"\n\nConfirme que os aparelhos/valores estão preparados. Deseja continuar?")) return;
      const sequenceStore = await bridgeRequest("/command", {command:"Store Cue 1 Sequence "+n});
      const sequenceLabel = await bridgeRequest("/command", {command:'Label Sequence '+n+' "'+cleanName+'"'});
      const responses = ["Sequence "+n+": "+String(sequenceStore.response || "Store enviado."),String(sequenceLabel.response || "Nome enviado.")];
      if (grandmaSavePreset) {
        const presetStore = await bridgeRequest("/command", {command:"Store Preset "+pt+"."+pn});
        const presetLabel = await bridgeRequest("/command", {command:'Label Preset '+pt+"."+pn+' "'+cleanName+'"'});
        responses.push("Preset "+pt+"."+pn+": "+String(presetStore.response || "Store enviado."),String(presetLabel.response || "Nome enviado."));
      }
      setGrandmaResponse(responses.join("\n\n"));
      setGrandmaBridgeStatus("Cadastro enviado. Confira Sequence"+(grandmaSavePreset?" e Preset":"")+" na tela da GrandMA2. Nenhum Go foi executado.");
      await readGrandmaCatalog();
    } catch (e) { setGrandmaBridgeStatus(e instanceof Error ? e.message : String(e)); }
  };

  const [lightingGroups, setLightingGroups] = useState<LightingGroup[]>(defaultLightingGroups());
  const [lightingScenes, setLightingScenes] = useState<LightingScene[]>([]);
  const [lightingName, setLightingName] = useState("Nova cena");
  const [lightingPreset, setLightingPreset] = useState("custom");
  const [lightingTransition, setLightingTransition] = useState(3);

  const importGrandmaXml = async (files?: FileList | File[]) => {
    const selected = Array.from(files ?? []);
    if (!selected.length) return;
    if (selected.some(file => !/\.xml$/i.test(file.name))) {
      setGrandmaImportStatus("Selecione somente arquivos XML exportados pela GrandMA2. Arquivos .show e ZIP não são XML e não serão interpretados incorretamente.");
      return;
    }
    const totalBytes = selected.reduce((sum, file) => sum + file.size, 0);
    if (selected.some(file => file.size > 10 * 1024 * 1024) || totalBytes > 40 * 1024 * 1024) {
      setGrandmaImportStatus("Cada XML deve ter até 10 MB e o conjunto até 40 MB.");
      return;
    }
    try {
      const found: {kind:string;name:string;number:string;detail?:string}[] = [];
      const counts = new Map<string, number>();
      for (const file of selected) {
        const source = await file.text();
        if (!source.trim() || /<!DOCTYPE|<!ENTITY/i.test(source)) throw new Error(file.name + ": XML vazio ou com declarações externas não permitidas.");
        const documentXml = new DOMParser().parseFromString(source, "application/xml");
        if (documentXml.querySelector("parsererror")) throw new Error(file.name + ": o arquivo não contém um XML válido.");
        const kindNames: Record<string,string> = {
          group:"Grupo", sequ:"Sequência", sequence:"Sequência", cue:"Cue",
          preset:"Preset", effect:"Effect", macro:"Macro", fixture:"Fixture",
          fixturetype:"Tipo de fixture", page:"Page", executor:"Executor"
        };
        for (const element of Array.from(documentXml.getElementsByTagName("*"))) {
          const tag = (element.localName || element.tagName.split(":").pop() || element.tagName).toLowerCase();
          const inCueData = element.parentElement?.localName?.toLowerCase() === "cuedata";
          const kind = inCueData && tag === "preset" ? "Preset referenciado" : kindNames[tag];
          if (!kind) continue;
          // O XML de Sequence inclui referências de preset dentro dos CueData; elas não são exportações completas de preset.
          const rawIndex = element.getAttribute("index");
          const indexedKinds = ["group","sequ","sequence","preset","effect","macro","fixture","fixturetype","page"];
          let number = rawIndex && indexedKinds.includes(tag) ? String(Number(rawIndex) + 1)
            : element.getAttribute("number") || element.getAttribute("no") || element.getAttribute("id") || "";
          if (inCueData && tag === "preset") {
            const path = Array.from(element.children)
              .filter(child => (child.localName || child.tagName).toLowerCase() === "no")
              .map(child => child.textContent?.trim()).filter(Boolean);
            if (path.length) number = path.join(".");
          }
          const childName = Array.from(element.children).find(child => (child.localName || child.tagName).toLowerCase() === "name");
          const name = element.getAttribute("name") || element.getAttribute("Name") || childName?.textContent?.trim() || "";
          if (!number && !name) continue;
          let detail = file.name;
          if (inCueData && tag === "preset") detail += " · referência em CueData (não é export completo)";
          if (tag === "group") {
            const fixtureIds = Array.from(element.getElementsByTagName("*"))
              .filter(child => (child.localName || child.tagName).toLowerCase() === "subfixture")
              .map(child => child.getAttribute("fix_id") || child.getAttribute("cha_id"))
              .filter(Boolean);
            detail += " · " + fixtureIds.length + " subfixtures";
          } else if (tag === "sequ" || tag === "sequence") {
            const cues = Array.from(element.children).filter(child =>
              (child.localName || child.tagName).toLowerCase() === "cue"
              && child.getAttributeNS("http://www.w3.org/2001/XMLSchema-instance", "nil") !== "true"
            );
            detail += " · " + cues.length + " cues";
          } else if (tag === "cue") {
            const cueNumber = Array.from(element.children).find(child => (child.localName || child.tagName).toLowerCase() === "number");
            const actualNumber = cueNumber?.getAttribute("number");
            if (actualNumber) { number = actualNumber; detail += " · Cue " + actualNumber; }
            const dataCount = Array.from(element.getElementsByTagName("*")).filter(child => (child.localName || child.tagName).toLowerCase() === "cuedata").length;
            detail += " · " + dataCount + " valores";
          }
          found.push({kind,name:name || "(sem nome)",number,detail});
          counts.set(kind, (counts.get(kind) || 0) + 1);
          if (found.length >= 5000) break;
        }
        if (found.length >= 5000) break;
      }
      setGrandmaImportedXmlName(selected.map(file => file.name).join(", "));
      setGrandmaImportedObjects(found);
      const summary = [...counts.entries()].map(([kind,count]) => count + " " + kind.toLowerCase()).join(", ");
      setGrandmaImportStatus(found.length
        ? "Leitura estruturada concluída: " + found.length + " objetos. " + (summary || "Sem categorias reconhecidas.") + ". Dados apenas pré-visualizados; nada foi enviado ou gravado na mesa."
        : "XML válido, mas sem objetos reconhecíveis. Confirme se exportou Groups, Sequences/Cues, Presets, Fixtures, Effects e Macros.");
    } catch (error) {
      setGrandmaImportedXmlName("");
      setGrandmaImportedObjects([]);
      setGrandmaImportStatus(error instanceof Error ? error.message : "Falha ao analisar os XMLs.");
    }
  };

  const sendSavedLightingSceneToGrandma = async () => {
    const scene = lightingScenes.find(item => item.id === grandmaSelectedLightingSceneId);
    const sequence = Number(grandmaSequenceNumber);
    if (!scene) { setGrandmaBridgeStatus("Selecione uma cena salva no simulador."); return; }
    if (!Number.isInteger(sequence) || sequence < 1 || sequence > 9999) { setGrandmaBridgeStatus("Informe um número de Sequence válido."); return; }
    const mapped = scene.groups.map(group => ({group, maGroup:Number(group.grandmaGroup)}));
    const missing = mapped.filter(item => !Number.isInteger(item.maGroup) || item.maGroup < 1 || item.maGroup > 9999);
    if (missing.length) {
      setGrandmaBridgeStatus("Configure o número do Group da GrandMA2 para: "+missing.map(item=>item.group.name).join(", ")+". Faça isso no Estúdio de Iluminação e salve a cena novamente.");
      return;
    }
    const commands:string[] = [];
    for (const item of mapped) {
      // A GrandMA2 aplica valores armazenados no show por meio de presets.
      // O comando validado pelo operador é: Group 3 At Preset 4.11.
      // Não inventamos nomes de atributos (Dim/ColorRGB), pois variam conforme
      // o fixture e o perfil. Cada grupo envia somente os presets mapeados.
      const configuredPresets = item.group.grandmaPresets ?? {};
      const presetEntries = Object.entries(configuredPresets)
        .map(([type, number]) => ({ type: Number(type), number: String(number ?? "").trim() }))
        .filter(entry => entry.number !== "");
      if (!presetEntries.some(entry => entry.type === 2) && String(item.group.grandmaPositionPreset ?? "").trim()) {
        presetEntries.push({ type: 2, number: String(item.group.grandmaPositionPreset).trim() });
      }
      for (const preset of presetEntries) {
        const presetNumber = Number(preset.number);
        if (!Number.isInteger(preset.type) || preset.type < 1 || preset.type > 12 || !Number.isInteger(presetNumber) || presetNumber < 1 || presetNumber > 9999) {
          setGrandmaBridgeStatus("Preset inválido no grupo "+item.group.name+". Use tipo 1–12 e número 1–9999.");
          return;
        }
        commands.push("Group "+item.maGroup+" At Preset "+preset.type+"."+presetNumber);
      }
    }
    const hasErrors = (value:string) => /Error\s*#\s*\d+|UNKNOWN COMMAND|SYNTAX ERROR|ILLEGAL COMMAND|OBJECT DOES NOT EXIST/i.test(value);
    try {
      setGrandmaBridgeStatus("Verificando Sequence "+sequence+" e Cue 1 antes de preparar "+commands.length+" comandos...");
      const check = await bridgeRequest("/command",{command:"List Sequence "+sequence});
      const checkText = String(check.response || "");
      const sequenceExists = !/NO OBJECTS FOUND|NO OBJECTS|nenhum objeto/i.test(checkText);
      let cueExists = false;
      let cueText = "";
      if (sequenceExists) {
        const cueCheck = await bridgeRequest("/command",{command:"List Cue 1 Sequence "+sequence});
        cueText = String(cueCheck.response || "");
        if (hasErrors(cueText)) throw new Error("Não foi possível consultar o Cue 1: "+cueText);
        cueExists = !/NO OBJECTS FOUND|NO OBJECTS|nenhum objeto/i.test(cueText);
      }
      if (!commands.length) {
        setGrandmaBridgeStatus("Nenhum preset foi mapeado para os grupos desta cena. Abra cada grupo no Estúdio e informe os números dos presets existentes na GrandMA2. Nada foi enviado ou gravado.");
        setGrandmaResponse("A cena não gerou comandos. Mapeie pelo menos um preset válido (tipo 1–12) em cada grupo que deseja controlar.");
        return;
      }
      if (grandmaPendingLightingSceneId !== scene.id) {
        setGrandmaPendingLightingSceneId(scene.id);
        setGrandmaResponse("PRÉVIA DOS COMANDOS\n"+commands.join("\n")+"\n\n"+(sequenceExists ? checkText+"\n\n"+(cueExists ? cueText : "Cue 1 ainda não existe nesta Sequence.") : checkText));
        setGrandmaBridgeStatus(cueExists
          ? "A Sequence "+sequence+" já tem Cue 1. Confirme abaixo para substituí-lo pela cena selecionada e colocá-la no ar."
          : "Revise a confirmação abaixo. A cena será gravada no Cue 1 e executada automaticamente.");
        return;
      }
      setGrandmaPendingLightingSceneId("");
      const replies:string[] = [];
      const batch = await bridgeRequest("/batch", { commands });
      for (const item of (batch.results ?? [])) {
        const response = String(item.response || "");
        replies.push("> "+item.command+"\n"+(response || "Comando aceito; sem texto de retorno."));
      }
      if (!batch.completed) {
        throw new Error("A GrandMA2 recusou o comando "+(Number(batch.failedAt)+1)+". A sequência foi interrompida antes da gravação.\n"+replies.join("\n\n"));
      }
      const storeCommand = "Store Cue 1 Sequence "+sequence+" /overwrite /noconfirm";
      const store = await bridgeRequest("/command",{command:storeCommand});
      const storeText = String(store.response || "");
      replies.push("> "+storeCommand+"\n"+(storeText || "Comando de gravação enviado."));
      if (hasErrors(storeText)) throw new Error("A GrandMA2 recusou a gravação do Cue 1. Go não será executado.\n"+replies.join("\n\n"));
      const verify = await bridgeRequest("/command",{command:"List Cue 1 Sequence "+sequence});
      const verifyText = String(verify.response || "");
      replies.push("> List Cue 1 Sequence "+sequence+"\n"+(verifyText || "Sem retorno."));
      if (hasErrors(verifyText) || /NO OBJECTS FOUND|NO OBJECTS|nenhum objeto/i.test(verifyText)) {
        throw new Error("Não consegui confirmar o Cue 1 depois da gravação. Go não será executado.\n"+replies.join("\n\n"));
      }
      const cleanName = String(scene.name).replace(/["\r\n]/g,"").slice(0,48);
      const label = await bridgeRequest("/command",{command:'Label Sequence '+sequence+' "'+cleanName+'"'});
      const labelText = String(label.response || "");
      replies.push("> Label Sequence "+sequence+"\n"+(labelText || "Nome atualizado."));
      if (hasErrors(labelText)) throw new Error("Cue gravado, mas não foi possível atualizar o nome da Sequence. Go não foi executado.\n"+replies.join("\n\n"));
      const goCommand = "Go Sequence "+sequence;
      const go = await bridgeRequest("/command",{command:goCommand});
      const goText = String(go.response || "");
      replies.push("> "+goCommand+"\n"+(goText || "Comando Go enviado."));
      if (hasErrors(goText)) throw new Error("O Cue foi gravado, mas a GrandMA2 recusou o Go.\n"+replies.join("\n\n"));
      const dynamic = scene.groups.filter(group=>group.colorBehavior!=="static" || group.strobe>0 || (group.movement!=="fixed" && !Number.isInteger(Number(group.grandmaPositionPreset))));
      const dynamicNote = dynamic.length ? " Observação: efeitos dinâmicos/estrobo ainda dependem de efeitos ou macros programados na GrandMA2; RGB depende de aparelhos com atributos ColorRGB e movimento depende de preset Position configurado." : "";
      setGrandmaResponse(replies.join("\n\n"));
      setGrandmaBridgeStatus("Go enviado e aceito pela GrandMA2 para a Sequence "+sequence+". Confira visualmente os refletores para confirmar a saída física."+dynamicNote);
    } catch (e) {
      setGrandmaBridgeStatus(e instanceof Error ? e.message : String(e));
    }
  };


  useEffect(() => {
    if (!youtubeEmbedUrl) return;
    const videoId = youtubeEmbedUrl.match(/embed\/([A-Za-z0-9_-]{11})/)?.[1];
    if (!videoId) { setYoutubePlaybackStatus("ID do vídeo inválido."); return; }
    let player: any;
    let cancelled = false;
    const createPlayer = () => {
      if (cancelled || !(window as any).YT?.Player) return;
      const target = document.getElementById("shalom-youtube-player");
      if (!target) return;
      player = new (window as any).YT.Player(target, {
        videoId,
        playerVars: { autoplay: 1, playsinline: 1 },
        events: {
          onReady: () => setYoutubePlaybackStatus("Player pronto; solicitando reprodução."),
          onStateChange: (event: any) => {
            const states = (window as any).YT.PlayerState;
            if (event.data === states.PLAYING) { setYoutubePlaybackStatus("Reprodução confirmada pelo player do YouTube."); postMessage({ type: "youtube-playback-confirmed" }); }
            else if (event.data === states.PAUSED) setYoutubePlaybackStatus("Vídeo pausado.");
            else if (event.data === states.ENDED) setYoutubePlaybackStatus("Vídeo concluído.");
            else if (event.data === states.BUFFERING) setYoutubePlaybackStatus("Vídeo carregando.");
          },
          onError: (event: any) => { setYoutubePlaybackStatus("Erro do player do YouTube: " + event.data); postMessage({ type: "youtube-playback-failed", error: "Erro do player do YouTube: " + event.data }); }
        }
      });
    };
    const win = window as any;
    if (win.YT?.Player) createPlayer();
    else {
      const existing = document.getElementById("youtube-iframe-api");
      if (!existing) {
        const script = document.createElement("script");
        script.id = "youtube-iframe-api";
        script.src = "https://www.youtube.com/iframe_api";
        document.head.appendChild(script);
      }
      const prior = win.onYouTubeIframeAPIReady;
      win.onYouTubeIframeAPIReady = () => { if (typeof prior === "function") prior(); createPlayer(); };
    }
    return () => { cancelled = true; try { player?.destroy(); } catch {} };
  }, [youtubeEmbedUrl]);

  useEffect(() => {
    const off = onMessage(raw => {
      const m = raw as any;
      if (m.type === "managed-device-test-result") { setNotice((m.online ? "Equipamento respondeu" : "Falha no teste") + ": " + (m.name || "dispositivo") + (m.error ? " — " + m.error : " — HTTP " + m.statusCode)); }
      if (m.type === "vmix-test-result") { setVmixStatus(m.success ? m.message : (m.message || "Falha no teste")); }
      if (m.type === "vmix-action-result") { setVmixStatus(m.message); }
      if (m.type === "vmix-status-result") { setVmixStatus(m.message); }
      if (m.type === "open-youtube-url") { try { const parsed = new URL(String(m.url)); const id = parsed.hostname === "youtu.be" ? parsed.pathname.slice(1) : parsed.searchParams.get("v") || parsed.pathname.match(/\/embed\/([^/]+)/)?.[1] || ""; if (!/^[A-Za-z0-9_-]{11}$/.test(id)) throw new Error("Não foi possível identificar o vídeo do YouTube."); setYoutubeEmbedUrl("https://www.youtube-nocookie.com/embed/" + id + "?enablejsapi=1&autoplay=1&origin=" + encodeURIComponent(window.location.origin)); setYoutubePlaybackStatus("Player aberto; aguardando confirmação de reprodução."); } catch (e) { setNotice(e instanceof Error ? e.message : "URL do YouTube inválida."); } }
      if (m.type === "state") {
        setSongPlaylist(m.songPlaylist ?? []);
        setSendDefaults({...blankSendDefaults(), ...(m.sendDefaults ?? {})}); setVerses(m.verses ?? []); setOutputs(m.outputs ?? []); setLayers(m.layers ?? []); setEventSchedules(m.eventSchedules ?? []); setConnectionSettings(m.connectionSettings ?? blankConnections()); setManagedDevices(m.managedDevices ?? []); setLightingScenes(m.lightingScenes ?? []); setGroupBackgrounds(m.groupBackgrounds ?? { Ceia: "", Palavra: "", "Dízimo": "" });
        const ls = (m.layers ?? []) as Layer[];
        const content = ls.find(l => /conte[uú]do/i.test(l.name ?? ""));
        const bg = ls.find(l => /fundo|background/i.test(l.name ?? ""));
        if (content) { setContentLayer(String(content.index)); setCaptureLayer(String(content.index)); }
        if (bg) setBackgroundLayer(String(bg.index));
        if ((m.outputs ?? []).length) setOutput(String(m.outputs[0].index));
        postMessage({ type: "watch-bible", output: String((m.outputs ?? [])[0]?.index ?? 0), captureLayer: content?.index ?? 0 });
      }
      if (m.type === "captured") {
        setVerse(v => ({ ...v, reference: m.reference || "", book: m.book || "", text: m.text || "" }));
        setTab("add"); setNotice("Versículo da Bíblia do SPresenter atualizado automaticamente na prévia.");
      }
      if (m.type === "presented") {
        setNotice(m.background === "error" ? "Versículo apresentado. " + m.message : "Apresentado: " + (m.reference || m.message || "Conteúdo enviado"));
        if (m.guid && Number.isInteger(m.index)) setLastSentSongSection({ guid: m.guid, index: m.index });
      }
      if (m.type === "songs-found") {
        const localSongs = m.songs ?? [];
        if (localSongs.length) {
          setSongs(localSongs); setSongSearchSource("local"); setSongSearchStatus("Encontrado na biblioteca local do SPresenter."); setSearchingSongs(false);
        } else {
          setSongs([]); setSongSearchSource("online"); setSongSearchStatus("Não encontrado localmente. Procurando no catálogo online…");
          const term = String(m.query ?? "").trim();
          if (term) {
            const callbackName = "__shalomMusicSearch_" + Date.now() + "_" + Math.floor(Math.random() * 100000);
            const script = document.createElement("script");
            let timeout: number;
            const cleanup = () => {
              window.clearTimeout(timeout);
              script.remove();
              delete (window as any)[callbackName];
            };
            (window as any)[callbackName] = (payload: any) => {
              cleanup();
              const results = (payload.results ?? []).map((item: any) => ({
                guid: String(item.trackId), title: item.trackName, artist: item.artistName,
                album: item.collectionName, url: item.trackViewUrl, artwork: item.artworkUrl100,
                online: true
              }));
              setSongs(results);
              setSongSearchStatus(results.length ? "Resultados encontrados no catálogo online. Abra a loja para ouvir ou conferir." : "Não encontramos esse louvor no catálogo online. Tente título ou artista.");
              setSearchingSongs(false);
            };
            script.onerror = () => {
              cleanup(); setSongSearchStatus("Não foi possível acessar a busca online. Verifique a conexão e as permissões de rede do SPresenter."); setSearchingSongs(false);
            };
            script.src = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&country=br&media=music&entity=song&limit=12&callback=${callbackName}`;
            timeout = window.setTimeout(() => {
              cleanup(); setSongSearchStatus("A busca online demorou demais. Tente novamente."); setSearchingSongs(false);
            }, 12000);
            document.head.appendChild(script);
          } else { setSearchingSongs(false); }
        }
      }
      if (m.type === "library-found") {
        const assets = m.assets ?? [];
        setLibraryAssets(assets); setLoadingLibrary(false);
        const firstVisual = assets.find((asset: any) => ["image", "video", "backgroundvideo", "motion", "motionbackground", "animatedbackground", "worshipwide"].includes(String(asset.type ?? "").toLowerCase()) || String(asset.guid ?? "").startsWith("worshipwide/"));
        if (firstVisual) setSelectedBackgroundGuid((current: string) => current || firstVisual.guid);
      }
      if (m.type === "background-presented") {
        setLastSentBackgroundAsset({ guid: m.guid, title: m.title });
        setNotice(m.message || "Fundo local enviado.");
      }
      if (m.type === "song-sections") setSongSections(v => ({ ...v, [m.guid]: m.sections ?? [] }));
      if (m.type === "notice" || m.type === "error") setNotice(m.message);
      if (m.type === "error") setBusy(false);
      if (m.type === "presented") setBusy(false);
    });
    postMessage({ type: "init" });
    return off;
  }, []);

  useEffect(() => {
    const clock = window.setInterval(() => setClockNow(Date.now()), 15000);
    return () => window.clearInterval(clock);
  }, []);

  useEffect(() => {
    const handleLiveShortcut = (event: KeyboardEvent) => {
      if (event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.key === "F10") {
        event.preventDefault();
        postMessage({ type: "clear-content", output, contentLayer });
        setNotice("Letra / conteúdo removido do telão (F10).");
      } else if (event.key === "F11") {
        event.preventDefault();
        postMessage({ type: "clear-background", output, backgroundLayer });
        setNotice("Fundo removido do telão (F11).");
      }
    };
    window.addEventListener("keydown", handleLiveShortcut);
    return () => window.removeEventListener("keydown", handleLiveShortcut);
  }, [output, contentLayer, backgroundLayer]);

  useEffect(() => {
    const reference = bibleReference.trim();
    if (!reference) { setBibleResult(null); setBibleStatus(""); return; }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setBibleStatus("Buscando texto bíblico…");
      try {
        const match = reference.match(/^(.+?)\s+(\d{1,3})(?:\s*:\s*(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?)?$/);
        if (!match) throw new Error("Use Livro capítulo:versículo, por exemplo João 3:16 ou João 3:16-17.");
        const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").replace(/[^a-z0-9]/g, "");
        const books: Array<[string,string,string[]]> = [
          ["Gênesis","gn",["genesis","gen"]],["Êxodo","ex",["exodo","exodus"]],["Levítico","lv",["levitico","lev"]],["Números","nm",["numeros","num"]],["Deuteronômio","dt",["deuteronomio","deut"]],["Josué","js",["josue"]],["Juízes","jz",["juizes"]],["Rute","rt",["rute"]],["1 Samuel","1sm",["1samuel","i samuel"]],["2 Samuel","2sm",["2samuel","ii samuel"]],["1 Reis","1rs",["1reis","i reis"]],["2 Reis","2rs",["2reis","ii reis"]],["1 Crônicas","1cr",["1cronicas","i cronicas"]],["2 Crônicas","2cr",["2cronicas","ii cronicas"]],["Esdras","ed",["esdras"]],["Neemias","ne",["neemias"]],["Ester","et",["ester"]],["Jó","job",["jo","job"]],["Salmos","sl",["salmo","salmos"]],["Provérbios","pv",["proverbios"]],["Eclesiastes","ec",["eclesiastes"]],["Cânticos","ct",["canticos","cantares"]],["Isaías","is",["isaias"]],["Jeremias","jr",["jeremias"]],["Lamentações","lm",["lamentacoes"]],["Ezequiel","ez",["ezequiel"]],["Daniel","dn",["daniel"]],["Oséias","os",["oseias"]],["Joel","jl",["joel"]],["Amós","am",["amos"]],["Obadias","ob",["obadias"]],["Jonas","jn",["jonas"]],["Miquéias","mq",["miqueias"]],["Naum","na",["naum"]],["Habacuque","hc",["habacuque"]],["Sofonias","sf",["sofonias"]],["Ageu","ag",["ageu"]],["Zacarias","zc",["zacarias"]],["Malaquias","ml",["malaquias"]],["Mateus","mt",["mateus"]],["Marcos","mc",["marcos"]],["Lucas","lc",["lucas"]],["João","jo",["joao"]],["Atos","at",["atos"]],["Romanos","rm",["romanos"]],["1 Coríntios","1co",["1corintios","i corintios"]],["2 Coríntios","2co",["2corintios","ii corintios"]],["Gálatas","gl",["galatas"]],["Efésios","ef",["efesios"]],["Filipenses","fp",["filipenses"]],["Colossenses","cl",["colossenses"]],["1 Tessalonicenses","1ts",["1tessalonicenses","i tessalonicenses"]],["2 Tessalonicenses","2ts",["2tessalonicenses","ii tessalonicenses"]],["1 Timóteo","1tm",["1timoteo","i timoteo"]],["2 Timóteo","2tm",["2timoteo","ii timoteo"]],["Tito","tt",["tito"]],["Filemom","fm",["filemom"]],["Hebreus","hb",["hebreus"]],["Tiago","tg",["tiago"]],["1 Pedro","1pe",["1pedro","i pedro"]],["2 Pedro","2pe",["2pedro","ii pedro"]],["1 João","1jo",["1joao","i joao"]],["2 João","2jo",["2joao","ii joao"]],["3 João","3jo",["3joao","iii joao"]],["Judas","jd",["judas"]],["Apocalipse","ap",["apocalipse"]]
        ];
        const book = books.find(([name,,aliases]) => [name,...aliases].some(alias => normalize(alias) === normalize(match[1])));
        if (!book) throw new Error("Não reconheci esse livro bíblico. Confira a referência.");
        const chapter = Number(match[2]), first = Number(match[3] || 1), last = Number(match[4] || first);
        if (chapter < 1 || first < 1 || last < first || last-first > 5) throw new Error("Informe até seis versículos por consulta.");
        const response = await window.fetch(`https://abibliadigital.api.br/api/verses/${bibleVersion}/${book[1]}/${chapter}`);
        if (!response.ok) throw new Error("A fonte bíblica não respondeu. Verifique sua conexão e tente novamente.");
        const payload = await response.json();
        const rows = Array.isArray(payload) ? payload : (payload.verses || payload.data?.verses || []);
        const selected = rows.filter((item: any) => Number(item.number) >= first && Number(item.number) <= last);
        if (!selected.length || selected.length !== last-first+1) throw new Error("Não encontrei todos os versículos. Confira capítulo e numeração.");
        const text = selected.map((item: any) => `${item.number}. ${String(item.text || "").replace(/<[^>]*>/g," ").trim()}`).join("\n");
        if (!cancelled) { setBibleResult({reference:`${book[0]} ${chapter}:${first}${last>first?"-"+last:""}`,book:book[0],text}); setBibleStatus(""); }
      } catch (error) {
        if (!cancelled) { setBibleResult(null); setBibleStatus(error instanceof Error ? error.message : "Não foi possível consultar a Bíblia."); }
      }
    }, 500);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [bibleReference, bibleVersion]);

  const groups = useMemo(() => ["Todas", ...Array.from(new Set(verses.map(v => v.group || "Geral")))], [verses]);
  const filtered = useMemo(() => verses.filter(v =>
    (group === "Todas" || (v.group || "Geral") === group) &&
    (v.reference + " " + v.text + " " + v.theme).toLowerCase().includes(query.toLowerCase())
  ), [verses, group, query]);

  const powerpointRequest = async (route: string, body?: unknown) => {
    const response = await fetch("http://127.0.0.1:17843" + route, {
      method: body === undefined ? "GET" : "POST",
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || "Falha na comunicação com o auxiliar PowerPoint.");
    setPptConnected(true);
    if (typeof payload.running === "boolean") setPptRunning(payload.running);
    if (typeof payload.slide === "number") { setPptSlide(payload.slide); setPptGoto(String(payload.slide || 1)); }
    if (typeof payload.total === "number") setPptTotal(payload.total);
    return payload;
  };
  const refreshPowerPoint = async () => {
    try {
      const status = await powerpointRequest("/status");
      setPptStatus(status.running ? "Apresentação em execução" : status.presentationOpen ? "Arquivo aberto; apresentação ainda não iniciada" : "Auxiliar conectado; aguardando arquivo");
    } catch (error) {
      setPptConnected(false); setPptRunning(false);
      setPptStatus(error instanceof Error ? error.message : String(error));
    }
  };
  const uploadPowerPoint = async (file?: File) => {
    if (!file) return;
    if (!/\.(ppt|pptx)$/i.test(file.name)) { setPptStatus("Selecione um arquivo .ppt ou .pptx."); return; }
    setPptBusy(true); setPptStatus("Enviando apresentação original ao computador...");
    try {
      const response = await fetch("http://127.0.0.1:17843/upload", {
        method: "POST",
        headers: { "Content-Type": "application/octet-stream", "X-File-Name": encodeURIComponent(file.name) },
        body: file
      });
      const uploaded = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(uploaded.error || "Não foi possível enviar o arquivo ao auxiliar.");
      await powerpointRequest("/open", { path: uploaded.path });
      setPptFileName(file.name);
      setPptStatus("Apresentação original aberta no Microsoft PowerPoint. Clique em Iniciar.");
    } catch (error) {
      setPptConnected(false);
      setPptStatus(error instanceof Error ? error.message : String(error));
    } finally { setPptBusy(false); }
  };
  const runPowerPointAction = async (route: string, body?: unknown) => {
    setPptBusy(true);
    try {
      const result = await powerpointRequest(route, body ?? {});
      setPptStatus(result.running ? "Apresentação em execução" : result.presentationOpen ? "Arquivo aberto no PowerPoint" : "Apresentação encerrada");
    } catch (error) {
      setPptStatus(error instanceof Error ? error.message : String(error));
      setPptConnected(false);
    } finally { setPptBusy(false); }
  };
  useEffect(() => {
    if (tab === "live") {
      void refreshPowerPoint();
      if (!libraryAssets.length && !loadingLibrary) {
        setLoadingLibrary(true);
        postMessage({ type: "list-library", assetType: "all" });
      }
    }
  }, [tab]);

  function save() {
    if (!verse.reference.trim() || !verse.text.trim()) return;
    postMessage({ type: "save-verse", verse: { ...verse, id: verse.id || Date.now().toString(36), group: verse.group.trim() || "Geral" } });
    setVerse(blank()); setEditing(false); setTab("favorites");
  }
  function edit(v: Verse) { setVerse({ ...v }); setEditing(true); setTab("add"); }
  function present(v: Verse) {
    setBusy(true);
    postMessage({ type: "present", verse: v, output, contentLayer, backgroundLayer });
  }
  function move(delta: number, current: Verse) {
    const index = filtered.findIndex(v => v.id === current.id);
    const next = filtered[index + delta];
    if (next) present(next);
  }
  const layerOptions = layers.map(l => <option key={l.index} value={String(l.index)}>{l.name || "Camada " + l.index} (#{l.index})</option>);

  const isVisualAsset = (asset: any) => ["image", "video", "backgroundvideo", "motion", "motionbackground", "animatedbackground", "worshipwide"].includes(String(asset.type ?? "").toLowerCase()) || String(asset.guid ?? "").startsWith("worshipwide/");
  const visualAssets = libraryAssets.filter(isVisualAsset);
  const selectedBackgroundAsset = visualAssets.find((asset: any) => asset.guid === selectedBackgroundGuid) ?? null;
  const renderSongBackgroundPicker = (songGuid: string, songTitle: string) => {
    const selectedGuid = songBackgroundSelections[songGuid] || "";
    const selectedAsset = visualAssets.find((asset: any) => asset.guid === selectedGuid);
    const isOpen = backgroundPickerSongId === songGuid;

    return <div className="song-background-picker">
      <div className="song-background-current">
        {selectedAsset?.thumbnail
          ? <img src={selectedAsset.thumbnail} alt={"Prévia do fundo " + (selectedAsset.title || selectedAsset.name || "")} />
          : <div className="song-background-placeholder">{selectedAsset ? "Prévia indisponível" : "Sem fundo escolhido"}</div>}
        <div className="song-background-current-info">
          <strong>Fundo do louvor</strong>
          <small>{selectedAsset ? selectedAsset.title || selectedAsset.name || selectedAsset.type : "Nenhum fundo selecionado"}</small>
        </div>
        <button type="button" className="ghost" aria-expanded={isOpen} onClick={() => setBackgroundPickerSongId(isOpen ? "" : songGuid)}>
          {isOpen ? "Fechar prévias" : "Escolher fundo"}
        </button>
      </div>
      {isOpen && <div className="song-background-gallery" aria-label={"Prévias de fundo para " + songTitle}>
        {!visualAssets.length
          ? <p className="hint">{loadingLibrary ? "Carregando imagens..." : "Nenhuma imagem, vídeo ou motion disponível na biblioteca do SPresenter."}</p>
          : visualAssets.map((asset: any) => {
            const selected = asset.guid === selectedGuid;
            return <button
              type="button"
              key={asset.guid}
              className={"song-background-option" + (selected ? " selected" : "")}
              aria-pressed={selected}
              onClick={() => {
                setSongBackgroundSelections(current => ({ ...current, [songGuid]: asset.guid }));
                setBackgroundPickerSongId("");
                postMessage({ type: "present-library-background", guid: asset.guid, output, backgroundLayer });
              }}
            >
              {asset.thumbnail
                ? <img src={asset.thumbnail} alt="" loading="lazy" />
                : <span className="song-background-placeholder">Prévia indisponível</span>}
              <span>{asset.title || asset.name || "Mídia sem título"}</span>
              <small>{asset.type === "worshipwide" ? "Motion" : asset.type === "video" || asset.type === "backgroundVideo" ? "Vídeo" : "Imagem"}</small>
            </button>;
          })}
      </div>}
    </div>;
  };

  return <main onClick={() => { if (contextVerse) setContextVerse(null); }}>
    <header><div className="brand">✦</div><div><strong>SHALOM</strong><span>BÍBLIA INTELIGENTE</span></div><i className="online" /></header>
    <section className="hero"><small>PAINEL DE MINISTRAÇÃO</small><h1>A Palavra,<br/><em>em acesso rápido.</em></h1><p>Monte suas listas de versículos e apresente com um clique.</p></section>
    <nav aria-label="Navegação principal" role="tablist">
      <button type="button" role="tab" aria-selected={tab === "dashboard"} className={tab === "dashboard" ? "active" : ""} onClick={() => setTab("dashboard")}>◷ Painel principal</button>
      <button type="button" role="tab" aria-selected={tab === "scheduler"} className={tab === "scheduler" ? "active" : ""} onClick={() => { setTab("scheduler"); setEditingSchedule(false); setScheduleDraft(blankSchedule()); if (!libraryAssets.length) { setLoadingLibrary(true); postMessage({type:"list-library",assetType:"all"}); } }}>＋ Cadastro de eventos</button>
      <button type="button" role="tab" aria-selected={tab === "live"} className={tab === "live" ? "active" : ""} onClick={() => setTab("live")}>● Culto ao Vivo</button>
      <button type="button" role="tab" aria-selected={tab === "lighting"} className={tab === "lighting" ? "active" : ""} onClick={() => setTab("lighting")}>✦ Estúdio de iluminação</button>
      <button type="button" role="tab" aria-selected={tab === "library"} className={tab === "library" ? "active" : ""} onClick={() => { setTab("library"); setLoadingLibrary(true); postMessage({ type: "list-library", assetType: libraryType }); }}>▤ Biblioteca SPresenter</button>
      <button type="button" role="tab" aria-selected={tab === "categoryImages"} className={tab === "categoryImages" ? "active" : ""} onClick={() => setTab("categoryImages")}>▧ Imagens do culto</button>
      <button type="button" role="tab" aria-selected={tab === "favorites"} className={tab === "favorites" ? "active" : ""} onClick={() => setTab("favorites")}>★ Favoritos</button>
      <button type="button" role="tab" aria-selected={tab === "add"} className={tab === "add" ? "active" : ""} onClick={() => { setTab("add"); if (!verse.id) setVerse(blank()); }}>＋ Adicionar</button>
      <button type="button" role="tab" aria-selected={tab === "settings"} className={tab === "settings" ? "active" : ""} onClick={() => setTab("settings")}>⚙ Configurações</button>
    </nav>
    {notice && <div className="notice" onClick={() => setNotice("")}>{notice}<button>×</button></div>}

    {tab === "dashboard" && <section className="dashboard-shell">
      <div className="dashboard-heading"><div><small>SHALOM · CENTRAL DE AUTOMAÇÃO</small><h1>Painel de eventos</h1><p>Horários programados e ações previstas para a igreja.</p></div><div className="clock-card"><span>HORÁRIO LOCAL</span><strong>{new Date(clockNow).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</strong><small>{new Date(clockNow).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" })}</small></div></div>
      <div className="dashboard-toolbar"><div><strong>{eventSchedules.filter(e => e.enabled).length}</strong><span> eventos ativos</span></div><button className="primary" onClick={() => { setScheduleDraft(blankSchedule()); setEditingSchedule(false); setTab("scheduler"); if (!libraryAssets.length) { setLoadingLibrary(true); postMessage({type:"list-library",assetType:"all"}); } }}>＋ Cadastrar evento</button></div>
      {eventSchedules.filter(e => e.enabled).sort((a,b) => (a.date+a.time).localeCompare(b.date+b.time)).filter(e => new Date(e.date+"T"+e.time).getTime() >= clockNow - 60000).length === 0
        ? <div className="dashboard-empty"><div>◷</div><h2>Nenhum evento programado</h2><p>Quando você cadastrar um evento, o horário e todas as ações aparecerão aqui.</p><button className="primary" onClick={() => setTab("scheduler")}>Criar primeira programação</button></div>
        : <div className="event-list">{eventSchedules.filter(e => e.enabled).sort((a,b) => (a.date+a.time).localeCompare(b.date+b.time)).filter(e => new Date(e.date+"T"+e.time).getTime() >= clockNow - 60000).map(event => {
          const when = new Date(event.date+"T"+event.time);
          const minutes = Math.max(0, Math.floor((when.getTime()-clockNow)/60000));
          const actions = [event.coverGuid && "Capa no SPresenter", event.grandmaCommand && "Cena de luzes · GrandMA2", event.song && "Louvor: "+event.song, event.vmixFunction && "Cena vMix: "+event.vmixFunction, event.startStream && "Iniciar transmissão"].filter(Boolean);
          return <article className="event-card" key={event.id}><div className="event-time"><strong>{event.time}</strong><span>{when.toLocaleDateString("pt-BR",{weekday:"short",day:"2-digit",month:"short"})}</span></div><div className="event-details"><h2>{event.name}</h2><p>{actions.length ? actions.join(" · ") : "Nenhuma ação cadastrada"}</p><small>{minutes === 0 ? "Horário chegando" : minutes < 60 ? "Em "+minutes+" min" : "Em "+Math.floor(minutes/60)+"h "+(minutes%60)+"min"}</small></div><span className="event-status">PROGRAMADO</span></article>;
        })}</div>}
      <p className="scheduler-note">As programações são salvas no SPresenter. A execução automática dos comandos externos depende da conexão local configurada com o GrandMA2 e o vMix.</p>
    </section>}
    {tab === "scheduler" && <section className="card scheduler-form">
      <div className="section-title"><div><small>PROGRAMAÇÃO DO CULTO</small><h2>{editingSchedule ? "Editar evento" : "Cadastrar novo evento"}</h2></div><button className="ghost" onClick={() => { setEditingSchedule(false); setScheduleDraft(blankSchedule()); setTab("dashboard"); }}>Voltar ao painel</button></div>
      <label>Nome do evento<input value={scheduleDraft.name} onChange={e => setScheduleDraft(v => ({...v,name:e.target.value}))} placeholder="Ex.: Culto de domingo à noite" /></label>
      <div className="twocol"><label>Data<input type="date" value={scheduleDraft.date} onChange={e => setScheduleDraft(v => ({...v,date:e.target.value}))} /></label><label>Horário<input type="time" value={scheduleDraft.time} onChange={e => setScheduleDraft(v => ({...v,time:e.target.value}))} /></label></div>
      <div className="scheduler-section"><h3>① SPresenter · Capa</h3><label>Imagem, vídeo ou motion<select value={scheduleDraft.coverGuid} onChange={e => setScheduleDraft(v => ({...v,coverGuid:e.target.value}))}><option value="">Não alterar a capa</option>{visualAssets.map((asset:any)=><option key={asset.guid} value={asset.guid}>{asset.title || asset.name || asset.guid}</option>)}</select></label><button className="ghost" onClick={() => { setTab("library"); setLoadingLibrary(true); postMessage({type:"list-library",assetType:"all"}); }}>Atualizar biblioteca de mídias</button></div>
      <div className="scheduler-section"><h3>② GrandMA2 · Iluminação</h3><p className="hint">Carregue as sequences já cadastradas na mesa e escolha qual cena de iluminação ficará vinculada a este evento.</p><button type="button" className="ghost" disabled={grandmaSequencesLoading} onClick={readGrandmaSequences}>{grandmaSequencesLoading ? "Lendo cenas da mesa..." : "↻ Carregar cenas da GrandMA2"}</button>{grandmaSequencesStatus && <p className="hint">{grandmaSequencesStatus}</p>}<label>Cena / Sequence existente<select value={scheduleDraft.grandmaCommand} onChange={e => setScheduleDraft(v => ({...v,grandmaCommand:e.target.value}))}><option value="">Não selecionar cena de iluminação</option>{grandmaSequences.map(item=><option key={item.number} value={"Go Sequence "+item.number}>Sequence {item.number} · {item.name}</option>)}</select></label><label>Comando personalizado (opcional)<input value={scheduleDraft.grandmaCommand} onChange={e => setScheduleDraft(v => ({...v,grandmaCommand:e.target.value}))} placeholder="Ex.: Go Executor 1.1" /></label><p className="hint">A seleção gera o comando “Go Sequence número”. O comando fica salvo no evento; a execução automática da GrandMA2 pelo agendador ainda precisa ser conectada e validada.</p></div>
      <div className="scheduler-section"><h3>③ Louvor</h3><label>Louvor / identificação<input value={scheduleDraft.song} onChange={e => setScheduleDraft(v => ({...v,song:e.target.value}))} placeholder="Nome do louvor" /></label><label>URL do YouTube<input type="url" value={scheduleDraft.youtubeUrl || ""} onChange={e => setScheduleDraft(v => ({...v,youtubeUrl:e.target.value}))} placeholder="https://www.youtube.com/watch?v=..." /></label><p className="hint">No horário agendado, o plugin solicita abrir o link no navegador. O navegador ou SPresenter pode bloquear abertura automática; confirme que o navegador está autorizado a abrir links.</p></div>
      <div className="scheduler-section"><h3>④ vMix · Câmera e transmissão</h3><label>Função / cena do vMix<input value={scheduleDraft.vmixFunction} onChange={e => setScheduleDraft(v => ({...v,vmixFunction:e.target.value}))} placeholder="Ex.: PreviewInput,1 ou Cut" /></label><label className="checkline"><input type="checkbox" checked={scheduleDraft.startStream} onChange={e => setScheduleDraft(v => ({...v,startStream:e.target.checked}))} /> Iniciar transmissão ao vivo neste horário</label></div>
      <div className="actions"><button className="primary" disabled={!scheduleDraft.name.trim() || !scheduleDraft.date || !scheduleDraft.time} onClick={() => { postMessage({type:"save-event-schedule",schedule:{...scheduleDraft,id:scheduleDraft.id || Date.now().toString(36),enabled:true}}); setTab("dashboard"); setEditingSchedule(false); setScheduleDraft(blankSchedule()); }}>{editingSchedule ? "Salvar alterações" : "Salvar programação"}</button><button className="ghost" onClick={() => { setScheduleDraft(blankSchedule()); setEditingSchedule(false); setTab("dashboard"); }}>Cancelar</button></div>
      <p className="scheduler-note">O cadastro e o painel ficam disponíveis nesta versão. Antes de liberar execução automática, precisamos validar o canal de rede do GrandMA2 e do vMix para evitar disparos falsos.</p>
      <div className="saved-schedules"><h3>Programações cadastradas</h3>{eventSchedules.length ? eventSchedules.map(event=><div className="saved-schedule" key={event.id}><div><strong>{event.name}</strong><small>{event.date.split("-").reverse().join("/")} às {event.time}</small>{event.automationStatus && <small>Automação: {event.automationStatus === "completed" ? "concluída" : event.automationStatus === "paused" ? "pausada" : event.automationStatus === "running" ? "em execução" : "agendada"}</small>}{event.stepResults && <small>{Object.values(event.stepResults).filter(step => step.status === "success").length} etapa(s) concluída(s) · {Object.values(event.stepResults).filter(step => step.status === "failed").length} falha(s)</small>}{event.pauseReason && <small className="hint">{event.pauseReason}</small>}</div><div className="actions">{event.automationStatus === "paused" && <button className="primary" onClick={() => postMessage({type:"resume-event-schedule",id:event.id})}>Retomar execução</button>}<button className="ghost" onClick={() => {setScheduleDraft(event);setEditingSchedule(true);}}>Editar</button><button className="danger" onClick={() => postMessage({type:"delete-event-schedule",id:event.id})}>Excluir</button></div></div>) : <p className="hint">Nenhuma programação salva ainda.</p>}</div>
    </section>}
    {tab === "lighting" && <section className="card">
      <div className="lighting-studio-heading"><small>ESTÚDIO DE ILUMINAÇÃO · SIMULAÇÃO REALISTA</small><h2>Crie cenas para o palco</h2></div>
      <p className="hint">Prévia local segura: sem aparelhos conectados e sem envio de comandos à GrandMA2. Configure os grupos e associe os presets reais do show. O envio usa comandos “Group X At Preset tipo.número”; cor, intensidade, estrobo e animações da prévia não são convertidos em valores inexistentes na mesa.</p>
      <div className="importbox"><strong>Catálogo do show GrandMA2</strong><p className="hint">Leia os grupos, os 12 tipos de presets, sequences e macros para consultar o que já existe na mesa antes de mapear cada grupo.</p><button className="ghost" disabled={grandmaCatalogLoading} onClick={readGrandmaCatalog}>{grandmaCatalogLoading ? "Lendo show da mesa..." : "↻ Carregar funções e presets da GrandMA2"}</button>{grandmaBridgeStatus && <p className="hint">{grandmaBridgeStatus}</p>}{grandmaCatalog.length>0 && <p className="hint">{grandmaCatalog.length} categorias consultadas. Consulte o conteúdo completo em Configurações → Biblioteca da GrandMA2.</p>}</div>
      <label>Nome da cena<input value={lightingName} onChange={e => setLightingName(e.target.value)} /></label>
      <label>Preset<select value={lightingPreset} onChange={e => { const id=e.target.value; setLightingPreset(id); const preset=lightingPresets.find(p=>p.id===id); if (!preset) return; setLightingGroups(groups=>groups.map(g=>({...g,color:preset.color,movement:preset.movement,colorBehavior:preset.colorBehavior,strobe:(preset as any).strobe ?? 0}))); }}><option value="custom">Personalizado</option>{lightingPresets.map(p=><option key={p.id} value={p.id}>{p.name} — {p.description}</option>)}</select></label>
      <label>Transição (segundos)<input type="number" min="0" max="60" value={lightingTransition} onChange={e=>setLightingTransition(Math.max(0,Math.min(60,Number(e.target.value)||0)))}/></label>
      <style>{`@keyframes shalomBeam {0%,100%{transform:rotate(-24deg) translateX(-12px);opacity:.55}50%{transform:rotate(24deg) translateX(12px);opacity:1}} @keyframes shalomSweep {0%,100%{transform:rotate(-32deg)}50%{transform:rotate(32deg)}} @keyframes shalomPulse {0%,100%{opacity:.22}50%{opacity:.95}} @keyframes shalomHue {to{filter:hue-rotate(360deg)}} @keyframes shalomBlink {0%,49%,100%{opacity:1}50%,99%{opacity:.12}} @keyframes shalomFloorGlow {0%,100%{opacity:.18}50%{opacity:.48}}`}</style>
      <div className="importbox" style={{margin:"14px 0"}}>
        <strong>Prévia animada do palco</strong><p className="hint">Feixes, wash de cor e movimento por grupo. Simulação visual; não representa posicionamento ou saída DMX real.</p>
        <div style={{position:"relative",height:250,overflow:"hidden",borderRadius:10,background:"radial-gradient(ellipse at 50% 100%, #26334a 0%, #111827 48%, #070a11 100%)",border:"1px solid #394154",perspective:500}}>
          <div style={{position:"absolute",inset:"0 0 28% 0",background:"repeating-linear-gradient(90deg,transparent 0 11%,#ffffff08 11.2% 11.5%),linear-gradient(180deg,#ffffff08,transparent)",borderBottom:"1px solid #ffffff20"}}/>
          <div style={{position:"absolute",left:"27%",right:"27%",top:38,height:82,border:"5px solid #303b4d",background:"radial-gradient(ellipse at 50% 100%,#ffffff18,transparent 70%),linear-gradient(135deg,#0b1220,#172235)",boxShadow:"0 0 22px #0008,inset 0 0 18px #0008",borderRadius:3}}><div style={{position:"absolute",inset:5,background:"repeating-linear-gradient(0deg,transparent 0 10px,#ffffff08 11px 12px),repeating-linear-gradient(90deg,transparent 0 18px,#ffffff08 19px 20px)"}}/></div>
          <div style={{position:"absolute",left:"4%",right:"4%",top:16,height:8,background:"linear-gradient(180deg,#9aa5b5,#3d4858)",borderRadius:3,boxShadow:"0 3px 9px #000b"}}/>
          <div style={{position:"absolute",left:"7%",right:"7%",top:11,height:18,borderLeft:"2px solid #64748b",borderRight:"2px solid #64748b",background:"repeating-linear-gradient(90deg,transparent 0 42px,#64748b 43px 45px)"}}/>
          <div style={{position:"absolute",left:"5%",right:"5%",bottom:26,height:38,background:"linear-gradient(180deg,#3a4558,#171d29)",clipPath:"polygon(5% 0,95% 0,100% 100%,0 100%)",borderTop:"2px solid #718096"}}/>
          <div style={{position:"absolute",left:"8%",right:"8%",bottom:25,height:2,background:"#aab6c8",boxShadow:"0 0 12px #aab6c866"}}/>
          {lightingGroups.map((g,i)=>{const dur=(Math.max(5,105-g.speed)/10)+"s";const left=5+i*(90/Math.max(1,lightingGroups.length-1));const move=g.movement==="fixed"?"none":g.movement==="circle"?"shalomBeam "+dur+" ease-in-out infinite":"shalomSweep "+dur+" ease-in-out infinite";const behavior=g.colorBehavior==="pulse"?"shalomPulse "+dur+" ease-in-out infinite":g.colorBehavior==="rainbow"?"shalomHue "+dur+" linear infinite":g.colorBehavior==="wave"||g.colorBehavior==="chase"?"shalomPulse "+dur+" ease-in-out infinite":"";const blink=g.strobe>0?"shalomBlink "+Math.max(.15,1.5-g.strobe/100)+"s steps(2,end) infinite":"";return <div key={g.id} style={{position:"absolute",left:left+"%",top:12,width:1,height:205,display:"flex",justifyContent:"center",alignItems:"flex-start"}}>
            <div style={{position:"absolute",top:0,width:34,height:20,borderRadius:"6px 6px 4px 4px",background:"linear-gradient(135deg,#8994a8,#252d3b 55%,#111722)",border:"1px solid #b6c0cf",boxShadow:"0 3px 9px #000b",zIndex:4}}/>
            <div style={{position:"absolute",top:13,width:108,height:188,clipPath:"polygon(46% 0,54% 0,100% 100%,0 100%)",background:"linear-gradient(180deg,"+g.color+"66 0%, "+g.color+"33 38%, "+g.color+"0d 100%)",filter:"blur(7px)",opacity:g.intensity/100*.8,transformOrigin:"50% 0",animation:move}}/>
            <div style={{position:"absolute",top:13,width:64,height:188,clipPath:"polygon(47% 0,53% 0,100% 100%,0 100%)",background:"linear-gradient(180deg,"+g.color+"aa 0%, "+g.color+"55 42%, "+g.color+"05 100%)",filter:"blur(2px)",opacity:g.intensity/100,transformOrigin:"50% 0",animation:[move,behavior,blink].filter(Boolean).join(",")||"none"}}/>
            <div style={{position:"absolute",top:14,width:9,height:9,borderRadius:"50%",background:g.color,opacity:g.intensity/100,boxShadow:"0 0 10px 4px "+g.color+", 0 0 24px 10px "+g.color+"66",animation:[behavior,blink].filter(Boolean).join(",")||"none",zIndex:3}}/>
            <div style={{position:"absolute",bottom:32,width:Math.round(36+g.intensity*.65),height:18,borderRadius:"50%",background:"radial-gradient(ellipse,"+g.color+"66 0%, "+g.color+"22 48%, transparent 75%)",filter:"blur(5px)",opacity:g.intensity/100,animation:behavior||"none"}}/>
            <span style={{position:"absolute",bottom:0,transform:"translateX(-50%)",fontSize:10,color:"#e6eaf2",whiteSpace:"nowrap",textShadow:"0 1px 4px #000"}}>{g.name}</span></div>;})}
          <div style={{position:"absolute",left:"10%",right:"10%",bottom:28,height:24,background:"linear-gradient(90deg,transparent,#ffffff12,transparent)",filter:"blur(8px)",animation:"shalomFloorGlow 4s ease-in-out infinite"}}/>
        </div>
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(220px,1fr))",gap:12}}>
      {lightingGroups.map((g,i)=><div className="importbox" key={g.id}><strong>{g.name}</strong>
        <label>Group na GrandMA2<input type="number" min="1" max="9999" value={g.grandmaGroup ?? ""} placeholder="Ex.: 3" onChange={e=>setLightingGroups(gs=>gs.map((x,j)=>j===i?{...x,grandmaGroup:e.target.value}:x))}/></label>
        <details className="importbox" style={{margin:"8px 0"}}><summary style={{cursor:"pointer",fontWeight:700}}>Mapear presets da mesa (tipos 1–12)</summary><p className="hint">Informe o número do preset que já existe na GrandMA2. O comando gerado será “Group {g.grandmaGroup || "X"} At Preset tipo.número”. Deixe em branco o que não quiser aplicar.</p>
        {([{id:1,name:"Dimmer"},{id:2,name:"Position"},{id:3,name:"Gobo"},{id:4,name:"Color"},{id:5,name:"Beam"},{id:6,name:"Focus"},{id:7,name:"Shapers"},{id:8,name:"Video"},{id:9,name:"Control"},{id:10,name:"Sound"},{id:11,name:"Media"},{id:12,name:"3D"}]).map(p=><label key={p.id}>{p.id} · {p.name}<input type="number" min="1" max="9999" value={(g.grandmaPresets?.[String(p.id)] ?? (p.id===2 ? g.grandmaPositionPreset : "")) || ""} placeholder="Não aplicar" onChange={e=>setLightingGroups(gs=>gs.map((x,j)=>j===i?{...x,grandmaPresets:{...(x.grandmaPresets||{}),[String(p.id)]:e.target.value},...(p.id===2?{grandmaPositionPreset:e.target.value}:{})}:x))}/></label>)}</details>
        <label>Cor (prévia)<input type="color" value={g.color} onChange={e=>setLightingGroups(gs=>gs.map((x,j)=>j===i?{...x,color:e.target.value}:x))}/></label>
        <label>Intensidade: {g.intensity}%<input type="range" min="0" max="100" value={g.intensity} onChange={e=>setLightingGroups(gs=>gs.map((x,j)=>j===i?{...x,intensity:Number(e.target.value)}:x))}/></label>
        <label>Movimento<select value={g.movement} onChange={e=>setLightingGroups(gs=>gs.map((x,j)=>j===i?{...x,movement:e.target.value}:x))}><option value="fixed">Fixo</option><option value="sweep">Varredura</option><option value="circle">Circular</option></select></label>
        <label>Comportamento de cor<select value={g.colorBehavior} onChange={e=>setLightingGroups(gs=>gs.map((x,j)=>j===i?{...x,colorBehavior:e.target.value}:x))}><option value="static">Estática</option><option value="wave">Onda</option><option value="rainbow">Ciclo</option><option value="pulse">Pulso</option><option value="chase">Perseguição</option></select></label>
        <label>Velocidade: {g.speed}<input type="range" min="0" max="100" value={g.speed} onChange={e=>setLightingGroups(gs=>gs.map((x,j)=>j===i?{...x,speed:Number(e.target.value)}:x))}/></label>
        <label>Estrobo: {g.strobe}%<input type="range" min="0" max="100" value={g.strobe} onChange={e=>setLightingGroups(gs=>gs.map((x,j)=>j===i?{...x,strobe:Number(e.target.value)}:x))}/></label>
        <div style={{height:12,borderRadius:6,background:g.color,opacity:g.intensity/100,boxShadow:"0 0 18px "+g.color}}/>
      </div>)}</div>
      <div className="actions"><button className="primary" onClick={()=>postMessage({type:"save-lighting-scene",scene:{id:"scene-"+Date.now(),name:lightingName.trim()||"Nova cena",preset:lightingPreset,transition:lightingTransition,groups:lightingGroups.map(g=>({...g,grandmaGroup:String(g.grandmaGroup ?? "").trim()}))}})}>Salvar cena</button><button className="ghost" onClick={()=>{setLightingGroups(defaultLightingGroups());setLightingPreset("custom");}}>Restaurar padrão</button></div>
      <h3>Cenas salvas</h3>{!lightingScenes.length?<p className="hint">Ainda não há cenas salvas.</p>:lightingScenes.map(scene=><div className="verse" key={scene.id}><div className="verse-head"><div><strong>{scene.name}</strong><small>{scene.groups.length} grupos · transição {scene.transition}s</small></div><button className="go" onClick={()=>{setLightingName(scene.name);setLightingPreset(scene.preset);setLightingTransition(scene.transition);setLightingGroups(scene.groups);}}>Carregar no simulador</button></div></div>)}
    </section>}
    {tab === "live" && <>
      <section className="card">
        <small>CONTROLE DURANTE O CULTO</small><h2>Bíblia</h2>
        <p className="hint">Digite a referência. O texto aparece automaticamente aqui embaixo, sem abrir outro painel e sem importar conteúdo.</p>
        <label>Versão da Bíblia<select value={bibleVersion} onChange={e => { setBibleVersion(e.target.value); setBibleResult(null); }}>
          {bibleVersions.map(version => <option key={version.id} value={version.id}>{version.name}</option>)}
        </select></label>
        <label>Livro, capítulo e versículo<input value={bibleReference} onChange={e => setBibleReference(e.target.value)} placeholder="Ex.: João 3:16 ou Salmos 23:1-2" /></label>
        {bibleStatus && <p className="hint">{bibleStatus}</p>}
        {bibleResult && <div className="preview-card" style={{marginTop:14}}>
          <div className="preview-heading"><div><small>PRÉVIA DO TEXTO BÍBLICO · {bibleVersions.find(v => v.id === bibleVersion)?.id.toUpperCase()}</small><strong>{bibleResult.reference}</strong></div><span>● NÃO ESTÁ AO VIVO</span></div>
          <div className="screen-verse-text" style={{padding:"18px 12px",fontSize:20,lineHeight:1.55}}>{bibleResult.text}</div>
          <button className="primary wide" disabled={bibleQueue.some(item => item.reference === bibleResult.reference && item.version === bibleVersion)} onClick={() => setBibleQueue(items => [...items,{id:"bible-"+Date.now().toString(36),reference:bibleResult.reference,text:bibleResult.text,book:bibleResult.book || "",version:bibleVersion}])}>＋ Adicionar à lista prévia</button>
        </div>}
        {!bibleStatus && !bibleResult && bibleReference.trim() && <p className="hint">Digite uma referência completa, como João 3:16 ou João 3:16-17.</p>}
        <p className="hint">A busca usa a tradução selecionada. As opções são versões oferecidas pela fonte bíblica externa; o SDK do SPresenter não permite consultar automaticamente as traduções instaladas nele. Pesquisar e visualizar nunca altera o conteúdo que está ao vivo.</p>
      </section>
       <section className="card">
         <small>LISTA PRÉVIA</small><h2>Versículos preparados · {bibleQueue.length}</h2>
         {!bibleQueue.length ? <p className="hint">Adicione referências acima para montar a sequência.</p> : bibleQueue.map(item => <div className="verse" key={item.id}>
           <div className="verse-head"><div><strong>{item.reference}</strong><small>{item.version.toUpperCase()}</small></div><button className="primary" disabled={busy} onClick={() => present({id:"",reference:item.reference,text:item.text,book:item.book,group:"Palavra",background:"",theme:""})}>{busy ? "Enviando..." : "Enviar ao telão"}</button></div>
           <p>{item.text}</p><button className="ghost" onClick={() => setBibleQueue(items => items.filter(row => row.id !== item.id))}>Remover da lista</button>
         </div>)}
         <p className="hint">Cada botão envia somente o versículo daquela linha. O fundo configurado permanece preservado; a lista não envia automaticamente.</p>
       </section>
      <section className="card">
        <small>BIBLIOTECA DO SPRESENTER</small><h2>Louvores cadastrados</h2>
        <label>Buscar música<input value={songQuery} onChange={e => setSongQuery(e.target.value)} placeholder="Digite o nome do louvor..." onKeyDown={e => { if (e.key === "Enter" && songQuery.trim()) { setSearchingSongs(true); setSongSearchStatus("Consultando a biblioteca do SPresenter…"); setSongSearchSource(""); postMessage({ type: "search-songs", query: songQuery.trim() }); } }} /></label>
        <button className="primary" disabled={!songQuery.trim() || searchingSongs} onClick={() => { setSearchingSongs(true); setSongSearchStatus("Consultando a biblioteca do SPresenter…"); setSongSearchSource(""); postMessage({ type: "search-songs", query: songQuery.trim() }); }}>{searchingSongs ? "Buscando..." : "Buscar louvores"}</button>
        {songSearchStatus && <p className="hint">{searchingSongs ? "⏳ " : ""}{songSearchStatus}</p>}
        {songs.map(song => song.online ? <div className="verse" key={song.guid}>
          <div className="verse-head"><div><strong>{song.title}</strong><small>{song.artist}{song.album ? " • " + song.album : ""}</small></div><span className="hint">Internet</span></div>
          <p className="hint">Encontrado fora da biblioteca local. Para usar no telão, importe o louvor e sua letra/licença para o SPresenter.</p>
          {song.url && <a href={song.url} target="_blank" rel="noreferrer">Abrir na Apple Music / iTunes</a>}
        </div> : <div className="verse" key={song.guid}><div className="verse-head"><div><strong>{song.title || song.name}</strong><small>{song.artist || song.author || "Louvor cadastrado"}</small></div><div className="actions" style={{display:"flex",alignItems:"end",gap:8,flexWrap:"wrap"}}><button className="go" onClick={() => postMessage({ type: "get-song-sections", guid: song.guid })}>Ver partes</button></div></div>
          {renderSongBackgroundPicker(song.guid, song.title || song.name || "Louvor")}
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(220px,1fr))",gap:10,marginTop:10}}>
          {(songSections[song.guid] || []).map((section: any, index: number) => {
            const wasSent = lastSentSongSection?.guid === song.guid && lastSentSongSection.index === index;
            return <div key={index} style={{padding:12,border:wasSent ? "2px solid #22a06b" : "1px solid var(--border, #444)",borderRadius:8}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:8}}>
                <strong>{section.type || "Parte"} {index + 1}</strong>
                {wasSent && <span className="tag">✓ ENVIADO</span>}
              </div>
              {sectionBody(section) && <p style={{whiteSpace:"pre-wrap",margin:"8px 0"}}>{sectionBody(section)}</p>}
              <button className={wasSent ? "primary" : "ghost"} onClick={() => postMessage({ type: "present-song", guid: song.guid, index, output, contentLayer })}>{wasSent ? "✓ Parte enviada" : "▶ Enviar esta parte aos telões"}</button>
            </div>;
          })}
          </div>
          <button className="primary" style={{marginTop:8}} onClick={() => postMessage({ type: "present-song", guid: song.guid, index: 0, output, contentLayer })}>▶ Apresentar louvor</button>
        </div>)}
        {!songs.some((song:any)=>song.online) && songs.length > 0 && <div className="verse"><strong>Lista pré-definida de apresentação</strong><p className="hint">Adicione os louvores encontrados à ordem do culto. Depois abra um item da lista para ver as partes e apresentar como atualmente.</p>{songs.filter((song:any)=>!song.online).map((song:any)=><button className="ghost" key={song.guid} disabled={songPlaylist.some((item:any)=>item.guid===song.guid)} onClick={()=>{const next=[...songPlaylist,{guid:song.guid,title:song.title||song.name,artist:song.artist||song.author||""}];setSongPlaylist(next);postMessage({type:"save-song-playlist",songs:next});}}>{songPlaylist.some((item:any)=>item.guid===song.guid)?"✓ Já está na lista":"＋ Adicionar à lista"} · {song.title||song.name}</button>)}</div>}
        {songPlaylist.length > 0 && <div className="verse"><div className="verse-head"><strong>Ordem de apresentação ({songPlaylist.length})</strong><button className="ghost" onClick={()=>{setSongPlaylist([]);setActivePlaylistSong("");postMessage({type:"save-song-playlist",songs:[]});}}>Limpar lista</button></div>{songPlaylist.map((item:any,index:number)=><div key={item.guid} style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:8,padding:"8px 0",borderBottom:"1px solid var(--border, #444)"}}><span>{index+1}. {item.title}</span><div className="actions"><button className="go" onClick={()=>{setActivePlaylistSong(item.guid);if(!songSections[item.guid])postMessage({type:"get-song-sections",guid:item.guid});}}>Ver partes / apresentar</button><button className="ghost" onClick={()=>{const next=songPlaylist.filter((x:any)=>x.guid!==item.guid);setSongPlaylist(next);postMessage({type:"save-song-playlist",songs:next});}}>Remover</button></div></div>)}</div>}
        {activePlaylistSong && songPlaylist.find((item:any)=>item.guid===activePlaylistSong) && <div className="verse"><strong>Louvor selecionado: {songPlaylist.find((item:any)=>item.guid===activePlaylistSong).title}</strong><button className="ghost" onClick={()=>setActivePlaylistSong("")}>Fechar partes</button>{renderSongBackgroundPicker(activePlaylistSong, songPlaylist.find((item:any)=>item.guid===activePlaylistSong).title || "Louvor")}{(songSections[activePlaylistSong]||[]).map((section:any,index:number)=><div key={index} style={{padding:10,borderBottom:"1px solid var(--border, #444)"}}><strong>{section.type||"Parte"} {index+1}</strong><p style={{whiteSpace:"pre-wrap"}}>{sectionBody(section)}</p><button className="primary" onClick={()=>postMessage({type:"present-song",guid:activePlaylistSong,index,output,contentLayer})}>▶ Apresentar esta parte</button></div>)}<button className="primary" onClick={()=>postMessage({type:"present-song",guid:activePlaylistSong,index:0,output,contentLayer})}>▶ Apresentar louvor</button></div>}
        {!songs.length && !searchingSongs && !songSearchStatus && <p className="hint">Pesquise para localizar primeiro na biblioteca do SPresenter e, se não houver resultado, na internet.</p>}
        <p className="hint">A busca online mostra título, artista e álbum, com link para a loja. Letras protegidas por direitos autorais não são copiadas automaticamente; louvores cadastrados localmente continuam com prévia e envio direto.</p>
      </section>
      <section className="card">
        <small>FUNDOS E MOTIONS DO SPRESENTER</small><h2>Imagens, vídeos e Worshipwide</h2>
        <p className="hint">Escolha imagens, vídeos e motions disponíveis na biblioteca local ou já adicionados ao setlist ativo. A prévia não altera o telão; somente o botão de envio muda a camada Fundo.</p>
        <button className="ghost" disabled={loadingLibrary} onClick={() => { setLoadingLibrary(true); postMessage({ type: "list-library", assetType: "all" }); }}>{loadingLibrary ? "Carregando biblioteca..." : "Atualizar mídias locais"}</button>
        <label>Mídia da biblioteca<select value={selectedBackgroundGuid} onChange={e => { const guid=e.target.value; setSelectedBackgroundGuid(guid); const asset=visualAssets.find((item:any)=>item.guid===guid); if(asset) postMessage({type:"present-library-background",guid:asset.guid,output,backgroundLayer}); }}>
          <option value="">Selecione imagem, vídeo ou fundo animado...</option>
          {visualAssets.map((asset: any) => <option key={asset.guid} value={asset.guid}>{asset.title || asset.name || "Mídia sem título"} · {asset.type === "worshipwide" ? "Worshipwide / Motion" : asset.type === "backgroundVideo" || asset.type === "video" ? "Vídeo / Fundo animado" : asset.type}</option>)}
        </select></label>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(220px,1fr))",gap:12,marginTop:12}}>
          <div className="importbox">
            <strong>Prévia selecionada</strong>
            {selectedBackgroundAsset?.thumbnail
              ? <img src={selectedBackgroundAsset.thumbnail} alt={selectedBackgroundAsset.title || "Prévia da mídia"} style={{display:"block",width:"100%",aspectRatio:"16/9",objectFit:"contain",marginTop:8,borderRadius:8}} />
              : <div style={{marginTop:8,aspectRatio:"16/9",display:"grid",placeItems:"center",background:"rgba(120,120,120,.12)",borderRadius:8}}>Prévia não disponível</div>}
            <p className="hint">{selectedBackgroundAsset ? (selectedBackgroundAsset.title || selectedBackgroundAsset.name) + " · " + selectedBackgroundAsset.type : "Selecione uma mídia local."}</p>
            <button className="primary wide" disabled={!selectedBackgroundAsset} onClick={() => postMessage({ type:"present-library-background", guid:selectedBackgroundAsset.guid, output, backgroundLayer })}>▶ Enviar fundo para os telões</button>
            <button className="ghost wide" onClick={() => postMessage({ type:"clear-background", output, backgroundLayer })}>Remover fundo atual</button>
          </div>
          <div className="importbox">
            <strong>Último fundo enviado</strong>
            {lastSentBackgroundAsset ? <>
              <span className="tag" style={{display:"inline-block",marginTop:8}}>● NO TELÃO</span>
              <p>{lastSentBackgroundAsset.title}</p>
            </> : <p className="hint">Nenhuma mídia enviada por este painel nesta sessão.</p>}
          </div>
        </div>
        <p className="hint">A lista inclui imagens e vídeos da biblioteca e motions que já estejam no setlist ativo. O catálogo remoto completo do Worshipwide ainda não é enumerável pela API pública do plugin. Imagens usam o renderer do SPresenter; vídeos e motions são enviados como fundo. A camada Conteúdo do louvor é preservada.</p>
      </section>
      <section className="card">
        <small>COMUNICAÇÃO COM A IGREJA</small><h2>Mensagem informativa</h2>
        <label>Texto para o telão<textarea rows={4} value={messageText} onChange={e => setMessageText(e.target.value)} placeholder="Ex.: Atenção: após o culto teremos reunião..." /></label>
        <button className="primary" disabled={!messageText.trim()} onClick={() => postMessage({ type: "present-message", text: messageText, output, contentLayer })}>Apresentar mensagem</button>
        <button className="ghost" style={{marginLeft:8}} onClick={() => postMessage({ type: "clear-content", output, contentLayer })}>Retirar mensagem</button>
      </section>
      <section className="card">
        <small>APRESENTAÇÕES MULTIMÍDIA · POWERPOINT NATIVO</small><h2>Anúncios e apresentações</h2>
        <p className="hint">Selecione o arquivo original .ppt ou .pptx. O auxiliar abre o Microsoft PowerPoint instalado neste computador; vídeos, animações, transições e efeitos são reproduzidos pelo próprio PowerPoint, sem converter os slides em imagens.</p>
        <div className="importbox">
          <strong>1. Arquivo da apresentação</strong>
          <label>Carregar PowerPoint (.ppt / .pptx)<input type="file" accept=".ppt,.pptx,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation" disabled={pptBusy} onChange={e => { void uploadPowerPoint(e.target.files?.[0]); e.currentTarget.value = ""; }} /></label>
          {pptFileName && <p className="hint">Arquivo: {pptFileName}</p>}
          <p className="hint">Sem limite fixo de tamanho no plugin. O envio depende do espaço disponível, da memória e do PowerPoint no computador auxiliar.</p>
        </div>
        <div className="importbox" style={{marginTop:12}}>
          <div className="verse-head"><div><strong>2. Controle da apresentação</strong><small>{pptStatus}</small></div><span className={pptConnected ? "tag" : "hint"}>{pptConnected ? "AUXILIAR CONECTADO" : "AGUARDANDO CONEXÃO"}</span></div>
          <div className="actions">
            <button className="ghost" disabled={pptBusy} onClick={refreshPowerPoint}>Testar / atualizar status</button>
            <button className="ghost" disabled={pptBusy} onClick={() => postMessage({ type: "clear", output, contentLayer, backgroundLayer })}>Limpar telão (conteúdo e fundo)</button>
            <button className="primary" disabled={pptBusy || !pptConnected || !pptFileName} onClick={() => void runPowerPointAction("/play")}>▶ Iniciar apresentação</button>
          </div>
          <div className="actions" style={{marginTop:10}}>
            <button className="ghost" disabled={pptBusy || !pptRunning} onClick={() => void runPowerPointAction("/previous")}>← Slide anterior</button>
            <button className="primary" disabled={pptBusy || !pptRunning} onClick={() => void runPowerPointAction("/next")}>Próximo slide →</button>
            <button className="ghost" disabled={pptBusy || !pptRunning} onClick={() => void runPowerPointAction("/black")}>Tela preta / voltar</button>
          </div>
          <div className="twocol" style={{marginTop:10}}>
            <label>Ir para o slide<input type="number" min="1" max={pptTotal || undefined} value={pptGoto} onChange={e => setPptGoto(e.target.value)} /></label>
            <div style={{display:"flex",alignItems:"end"}}><button className="ghost wide" disabled={pptBusy || !pptRunning || !pptGoto || Number(pptGoto)<1 || Number(pptGoto)>pptTotal} onClick={() => void runPowerPointAction("/goto",{slide:Number(pptGoto)})}>Ir para slide</button></div>
          </div>
          <p className="hint">Slide {pptSlide || "—"} de {pptTotal || "—"}</p>
          <div className="actions">
            <button className="danger" disabled={pptBusy || !pptConnected} onClick={() => void runPowerPointAction("/end")}>Encerrar apresentação</button>
            <button className="ghost" disabled={pptBusy || !pptConnected} onClick={() => void runPowerPointAction("/close")}>Fechar arquivo</button>
          </div>
        </div>
        <div className="scheduler-note" style={{marginTop:12}}>
          <strong>Configuração automática no Windows (uma única vez)</strong>
          <ol><li>Instale o Microsoft PowerPoint desktop no computador que opera o SPresenter.</li><li>Baixe os arquivos desta pasta e mantenha todos juntos: <a href="https://github.com/shalomcomuniaecristacanaa-hub/shalom-biblia-inteligente/tree/main/scripts/PowerPoint-Bridge" target="_blank" rel="noreferrer">Auxiliar PowerPoint Shalom</a>.</li><li>Execute <code>CONFIGURAR-INICIO-AUTOMATICO.bat</code> uma única vez. Ele registra o auxiliar na inicialização do Windows e já o inicia nesta sessão.</li><li>Depois disso, ao entrar no Windows, o auxiliar inicia sozinho. Ao abrir Culto ao Vivo, o plugin verifica a conexão; basta selecionar o PowerPoint.</li><li>Configure o vMix para capturar a tela desse computador por NDI ou captura de desktop em rede.</li></ol>
        </div>
        <p className="hint">O auxiliar escuta somente em 127.0.0.1:17843 e roda no mesmo computador em que o painel do SPresenter está aberto. Depois de configurar a inicialização automática, não é necessário abrir o INICIAR.bat a cada culto. O vMix pode continuar em outro computador. O comportamento de mídias incorporadas também depende de os arquivos vinculados estarem acessíveis e de codecs/fontes instalados no Windows.</p>
      </section>
      <section className="card livebar">
        <small>SAÍDA E CAMADAS DO TELÃO</small>
        <label>Saída<select value={output} onChange={e => setOutput(e.target.value)}>{outputs.map(o => <option key={o.index} value={String(o.index)}>{o.name || "Saída " + o.index} (#{o.index})</option>)}</select></label>
        <label>Camada Conteúdo<select value={contentLayer} onChange={e => setContentLayer(e.target.value)}>{layerOptions}</select></label>
        <label>Camada Fundo<select value={backgroundLayer} onChange={e => setBackgroundLayer(e.target.value)}>{layerOptions}</select></label>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(180px,1fr))",gap:10,marginTop:12}}>
          <button className="danger wide" onClick={() => postMessage({ type:"clear-content", output, contentLayer })}>Limpar letra / conteúdo · F10</button>
          <button className="ghost wide" onClick={() => postMessage({ type:"clear-background", output, backgroundLayer })}>Limpar fundo · F11</button>
        </div>
        <p className="hint">F10 limpa somente a camada Conteúdo. F11 limpa somente a camada Fundo. Os atalhos funcionam enquanto o painel do plugin estiver aberto.</p>
      </section>
    </>}
    {tab === "library" && <section className="card">
      <small>ITENS JÁ CADASTRADOS NO SPRESENTER</small><h2>Biblioteca do SPresenter</h2>
      <p className="hint">Lista os arquivos e louvores existentes na biblioteca do SPresenter. A Bíblia nativa é uma biblioteca separada e não é retornada pela API pública de assets.</p>
      <label>Tipo de conteúdo<select value={libraryType} onChange={e => { setLibraryType(e.target.value); setLoadingLibrary(true); postMessage({ type: "list-library", assetType: e.target.value }); }}><option value="all">Todos os itens</option><option value="music">Louvores</option><option value="image">Imagens</option><option value="video">Vídeos</option><option value="slidePresentation">Apresentações</option><option value="audio">Áudios</option></select></label>
      <button className="ghost" disabled={loadingLibrary} onClick={() => { setLoadingLibrary(true); postMessage({ type: "list-library", assetType: libraryType }); }}>{loadingLibrary ? "Atualizando..." : "Atualizar lista"}</button>
      {libraryAssets.length === 0 ? <p className="hint">{loadingLibrary ? "Carregando biblioteca..." : "Nenhum item encontrado nesta categoria."}</p> : libraryAssets.map((asset: any) => <div className="verse" key={asset.guid}><div className="verse-head"><div><strong>{asset.title || asset.name || "Item sem título"}</strong><small>{asset.type || "Arquivo"}{asset.artist ? " • " + asset.artist : ""}</small></div><button className="go" onClick={() => { if (asset.type === "music") postMessage({ type: "present-song", guid: asset.guid, index: 0, output, contentLayer }); else postMessage({ type: "open-media" }); }}> {asset.type === "music" ? "▶ Enviar" : "Abrir mídia"} </button></div></div>)}
      <p className="hint">Louvores podem ser enviados diretamente para a camada Conteúdo. Para imagens, vídeos e apresentações, a lista permite localizar o item e abrir o painel nativo de mídia; o SDK não documenta uma operação genérica para projetar esses tipos.</p>
    </section>}
    {tab === "categoryImages" && <section className="card">
      <small>IMAGENS CONFIGURADAS</small><h2>Imagens do culto</h2>
      <p className="hint">Aqui aparecem as imagens cadastradas em Configurações. Envie o fundo de uma categoria ao telão ou remova o fundo atual.</p>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(220px,1fr))",gap:12}}>
        {(["Ceia", "Palavra", "Dízimo", "Ofertas"] as const).map(category => {
          const source = groupBackgrounds[category];
          return <div className="importbox" key={category}>
            <strong>{category}</strong>
            {source ? <img src={source} alt={"Imagem configurada para "+category} style={{display:"block",width:"100%",aspectRatio:"16/9",objectFit:"contain",marginTop:8,borderRadius:8}} /> : <div style={{marginTop:8,aspectRatio:"16/9",display:"grid",placeItems:"center",background:"rgba(120,120,120,.12)",borderRadius:8}}>Nenhuma imagem configurada</div>}
            <div className="actions" style={{marginTop:10}}>
              <button className="primary" disabled={!source} onClick={() => postMessage({type:"present-category-background",category,backgroundSource:source,output,backgroundLayer})}>Enviar ao telão</button>
              <button className="ghost" onClick={() => postMessage({type:"clear-background",output,backgroundLayer})}>Remover do telão</button>
            </div>
          </div>;
        })}
      </div>
      <button className="ghost" style={{marginTop:12}} onClick={() => setTab("settings")}>Gerenciar imagens em Configurações</button>
    </section>}
    {tab === "favorites" && <>
      <section className="card">
        <small>FUNDO DA MINISTRAÇÃO</small>
        <h2>Enviar somente o fundo</h2>
        <p className="hint">Escolha a categoria para projetar sua imagem padrão sem enviar ou alterar o versículo na camada Conteúdo.</p>
        <label>Categoria<select value={backgroundCategory} onChange={e => setBackgroundCategory(e.target.value)}>
          <option value="Ceia">Ceia</option><option value="Palavra">Palavra</option><option value="Dízimo">Dízimo</option><option value="Ofertas">Ofertas</option>
        </select></label>
        {groupBackgrounds[backgroundCategory as keyof typeof groupBackgrounds] && <div className="importbox" style={{margin:"10px 0"}}><strong>Imagem configurada: {backgroundCategory}</strong><img src={groupBackgrounds[backgroundCategory as keyof typeof groupBackgrounds]} alt={"Fundo " + backgroundCategory} style={{display:"block",width:"100%",maxHeight:160,objectFit:"contain",marginTop:8,borderRadius:8}} /></div>}<button className="wide primary" disabled={!groupBackgrounds[backgroundCategory as keyof typeof groupBackgrounds]} onClick={() => postMessage({ type: "present-category-background", category: backgroundCategory, backgroundSource: groupBackgrounds[backgroundCategory as keyof typeof groupBackgrounds], output, backgroundLayer })}>Enviar fundo de {backgroundCategory}</button>
        <button className="wide ghost" onClick={() => postMessage({ type: "clear-background", output, backgroundLayer })}>Remover fundo do telão</button>
      </section>
      <section className="card livebar">
        <div><small>DESTINO DA PROJEÇÃO</small><strong>Saída {output}</strong></div>
        <label>Saída<select value={output} onChange={e => setOutput(e.target.value)}>{outputs.map(o => <option key={o.index} value={String(o.index)}>{o.name || "Saída " + o.index} (#{o.index})</option>)}</select></label>
        <div className="smallrow"><span>Conteúdo: {layers.find(l => String(l.index) === contentLayer)?.name || contentLayer}</span><span>Fundo: {layers.find(l => String(l.index) === backgroundLayer)?.name || backgroundLayer}</span></div>
      </section>
      <section className="library">
        <div className="section-title"><div><small>ATALHOS SALVOS</small><h2>Favoritos da ministração</h2></div><span className="count">{verses.length}</span></div>
        <input className="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Buscar referência, texto ou tema..." />
        <div className="groupchips">{groups.map(g => <button key={g} className={group === g ? "chosen" : ""} onClick={() => setGroup(g)}>{g}</button>)}</div>
        {filtered.length === 0 ? <div className="empty">Nenhum versículo salvo. Use “Adicionar” para criar sua primeira lista.</div> : <div className="verse-list">{filtered.map(v =>
          <article className="verse" key={v.id} onContextMenu={e => { e.preventDefault(); e.stopPropagation(); setContextVerse(v.id); }}>\n            {contextVerse === v.id && <div className="context-menu" onClick={e => e.stopPropagation()}><button onClick={() => { edit(v); setContextVerse(null); }}>＋ Adicionar / editar</button><button onClick={() => { present(v); setContextVerse(null); }}>▶ Apresentar</button><button onClick={() => setContextVerse(null)}>Fechar</button></div>}
            <div className="verse-head"><div><strong>{v.reference}</strong><small>{v.group || "Geral"}</small></div><div className="verse-actions"><button className="go" onClick={() => present(v)}>▶ APRESENTAR</button><button onClick={() => edit(v)}>Editar</button><button className="danger" onClick={() => postMessage({ type: "delete-verse", id: v.id })}>Excluir</button></div></div>
            <p>{v.text}</p>{v.theme && <span className="tag">{v.theme}</span>}
            <div className="sequence"><button onClick={() => move(-1, v)}>← Anterior</button><button onClick={() => move(1, v)}>Próximo →</button></div>
          </article>
        )}</div>}
      </section>
      <button className="wide primary" onClick={() => postMessage({ type: "restore-previous-background", output, contentLayer, backgroundLayer })}>Encerrar versículo e voltar ao fundo anterior</button>
      <button className="wide danger" onClick={() => postMessage({ type: "clear-content", output, contentLayer })}>Limpar letra / conteúdo · F10</button>
      <button className="wide ghost" onClick={() => postMessage({ type: "clear-background", output, backgroundLayer })}>Limpar fundo · F11</button>
      <button className="wide ghost" onClick={() => postMessage({ type: "clear", output, contentLayer, backgroundLayer })}>Limpar os dois</button>
    </>}
    {tab === "add" && <section className="card">
      <div className="section-title"><div><small>BIBLIOTECA PESSOAL</small><h2>{editing ? "Editar favorito" : "Adicionar versículo"}</h2></div></div>
      <div className="importbox"><strong>Sincronização automática com a Bíblia</strong><p>Deixe a Bíblia do SPresenter aberta e selecione o versículo para colocá-lo na camada Conteúdo. O Shalom acompanha essa camada e atualiza a prévia sozinho — não precisa importar nem digitar.</p><div className="actions"><button className="ghost" onClick={() => postMessage({ type: "open-bible" })}>Abrir Bíblia do SPresenter</button></div></div>
      {verse.text.trim() && <div className="preview-card">
        <div className="preview-heading"><div><small>PRÉVIA DO TELÃO</small><strong>Confira antes de enviar</strong></div><span>● NÃO ESTÁ AO VIVO</span></div>
        <div className="verse-screen-preview">
          <div className="screen-verse-text">{verse.text}</div>
          <div className="screen-verse-reference">{verse.reference || "Referência não informada"}</div>
        </div>
        <p className="hint">Esta é uma prévia dentro do plugin. Ela não altera a transmissão nem substitui o fundo que já está programado no SPresenter.</p>
        <button className="primary wide" disabled={!verse.reference.trim() || !verse.text.trim() || busy} onClick={() => present(verse)}>{busy ? "Enviando..." : "▶ Enviar para os telões"}</button>
      </div>}
      <label>Livro bíblico<input value={verse.book || ""} onChange={e => setVerse({ ...verse, book: e.target.value })} placeholder="Preenchido automaticamente ao importar" /></label>\n      <label>Referência bíblica<input value={verse.reference} onChange={e => setVerse({ ...verse, reference: e.target.value })} placeholder="Ex.: João 3:16" /></label>
      <label>Texto do versículo<textarea rows={5} value={verse.text} onChange={e => setVerse({ ...verse, text: e.target.value })} placeholder="Cole ou digite o texto bíblico..." /></label>
      <div className="twocol"><label>Categoria<select value={verse.group || "Geral"} onChange={e => setVerse({ ...verse, group: e.target.value })}><option value="Geral">Geral</option><option value="Ceia">Ceia</option><option value="Palavra">Palavra</option><option value="Dízimo">Dízimo</option></select></label><label>Tema<input value={verse.theme} onChange={e => setVerse({ ...verse, theme: e.target.value })} placeholder="Ex.: Fé, esperança" /></label></div>
      <label>Imagem de fundo — endereço da internet (opcional)<input value={verse.background.startsWith("data:image/") ? "" : verse.background} onChange={e => setVerse({ ...verse, background: e.target.value })} placeholder="https://... (imagem panorâmica)" /></label>
      <label>Ou escolha uma imagem do computador<input type="file" accept="image/jpeg,image/png,image/webp,image/gif,.jpg,.jpeg,.png,.webp,.gif" onChange={e => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type)) { setNotice("Formato não suportado. Escolha JPG, PNG, WEBP ou GIF."); e.target.value = ""; return; }
        if (file.size > 6 * 1024 * 1024) { setNotice("A imagem local deve ter até 6 MB."); e.target.value = ""; return; }
        const reader = new FileReader();
        reader.onload = () => setVerse(v => ({ ...v, background: String(reader.result ?? "") }));
        reader.onerror = () => setNotice("Não foi possível ler esse arquivo.");
        reader.readAsDataURL(file);
      }} /></label>
      {verse.background.startsWith("data:image/") && <div className="importbox"><strong>Imagem local selecionada</strong><img src={verse.background} alt="Pré-visualização do fundo" style={{display:"block",width:"100%",maxHeight:190,objectFit:"contain",marginTop:10,borderRadius:8}} /><button className="ghost" style={{marginTop:10}} onClick={() => setVerse(v => ({ ...v, background: "" }))}>Remover imagem local</button></div>}
      <p className="hint">Você pode usar uma URL pública ou selecionar um arquivo do computador. Imagens locais de até 6 MB ficam salvas junto ao favorito. Formatos: JPG, PNG, WEBP e GIF.</p>
      <div className="actions"><button className="primary" disabled={!verse.reference.trim() || !verse.text.trim()} onClick={save}>{editing ? "Salvar alterações" : "Salvar nos favoritos"}</button><button className="ghost" onClick={() => { setVerse(blank()); setEditing(false); setTab("favorites"); }}>Cancelar</button></div>
    </section>}
    {tab === "settings" && <>
    <section className="card">
      <small>DESTINOS PADRÃO DE ENVIO</small><h2>Configurações de envio por camada</h2>
      <p className="hint">Defina separadamente a saída e a camada usadas para Capa, Fundo e Conteúdo. Essas opções ficam salvas no plugin.</p>
      {([
        ["Capa","coverOutput","coverLayer"],["Fundo","backgroundOutput","backgroundLayer"],["Conteúdo","contentOutput","contentLayer"]
      ] as const).map(([label,outputKey,layerKey])=><div className="importbox" key={label}>
        <strong>{label}</strong><div className="twocol">
          <label>Saída<select value={sendDefaults[outputKey]} onChange={e=>setSendDefaults(v=>({...v,[outputKey]:e.target.value}))}>{outputs.map(o=><option key={o.index} value={String(o.index)}>{o.name||"Saída "+o.index} (#{o.index})</option>)}</select></label>
          <label>Camada<select value={sendDefaults[layerKey]} onChange={e=>setSendDefaults(v=>({...v,[layerKey]:e.target.value}))}>{layerOptions}</select></label>
        </div></div>)}
      <button className="primary" onClick={()=>postMessage({type:"save-send-defaults",sendDefaults})}>Salvar destinos padrão</button>
    </section>
    <section className="card">
      <small>PADRÃO VISUAL DAS MINISTRAÇÕES</small><h2>Imagens padrão por categoria</h2>
      <p className="hint">Escolha uma imagem para cada momento. Ela será usada nos versículos da categoria correspondente quando o favorito não tiver imagem própria.</p>
      {(["Ceia", "Palavra", "Dízimo", "Ofertas"] as const).map(category => <label key={category}>{category} — imagem padrão
        <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={e => {
          const file = e.target.files?.[0]; if (!file) return;
          if (!["image/jpeg","image/png","image/webp","image/gif"].includes(file.type)) { setNotice("Escolha JPG, PNG, WEBP ou GIF."); e.target.value = ""; return; }
          if (file.size > 6 * 1024 * 1024) { setNotice("A imagem deve ter até 6 MB."); e.target.value = ""; return; }
          const reader = new FileReader();
          reader.onload = () => setGroupBackgrounds(v => ({ ...v, [category]: String(reader.result ?? "") }));
          reader.onerror = () => setNotice("Não foi possível ler essa imagem.");
          reader.readAsDataURL(file);
        }} />
        {groupBackgrounds[category] && <div className="importbox"><strong>Imagem padrão selecionada</strong><img src={groupBackgrounds[category]} alt={"Fundo padrão " + category} style={{display:"block",width:"100%",maxHeight:150,objectFit:"contain",marginTop:8,borderRadius:8}}/><div className="actions" style={{marginTop:8}}><button className="primary" onClick={() => postMessage({ type: "present-category-background", category, backgroundSource: groupBackgrounds[category], output, backgroundLayer })}>Enviar fundo de {category}</button><button className="ghost" onClick={() => setGroupBackgrounds(v => ({ ...v, [category]: "" }))}>Remover imagem</button></div></div>}
      </label>)}
      <button className="primary" onClick={() => postMessage({ type: "save-group-backgrounds", groupBackgrounds })}>Salvar imagens padrão</button>
    </section>
    <section className="card">
      <small>REDE E EQUIPAMENTOS</small><h2>Gerenciador de dispositivos</h2>
      <p className="hint">Cadastre computadores e serviços HTTP da rede local. O teste consulta somente o endpoint de saúde configurado; não envia comandos de operação. Use IP privado e um serviço que ofereça uma rota GET de saúde.</p>
      <div className="importbox">
        <strong>Novo equipamento / computador</strong>
        <label>Nome<input value={deviceDraft.name} onChange={e=>setDeviceDraft(v=>({...v,name:e.target.value}))} placeholder="Ex.: Computador vMix" /></label>
        <div className="twocol">
          <label>Tipo<select value={deviceDraft.kind} onChange={e=>setDeviceDraft(v=>({...v,kind:e.target.value as ManagedDevice["kind"]}))}><option value="vmix">vMix</option><option value="agent">Agente Shalom</option><option value="other">Outro serviço</option></select></label>
          <label>IP privado<input value={deviceDraft.host} onChange={e=>setDeviceDraft(v=>({...v,host:e.target.value.trim()}))} placeholder="192.168.1.60" inputMode="decimal" /></label>
        </div>
        <div className="twocol">
          <label>Porta HTTP<input type="number" min="1" max="65535" value={deviceDraft.port} onChange={e=>setDeviceDraft(v=>({...v,port:e.target.value}))} /></label>
          <label>Rota de saúde<input value={deviceDraft.healthPath} onChange={e=>setDeviceDraft(v=>({...v,healthPath:e.target.value}))} placeholder="/health" /></label>
        </div>
        <button className="primary" disabled={!deviceDraft.name.trim() || !deviceDraft.host.trim() || !deviceDraft.port} onClick={()=>{
          const device: ManagedDevice={id:"device-"+Date.now().toString(36),name:deviceDraft.name.trim(),kind:deviceDraft.kind,host:deviceDraft.host.trim(),port:Number(deviceDraft.port),healthPath:deviceDraft.healthPath.trim()||"/health",enabled:true};
          const next=[...managedDevices,device]; setManagedDevices(next); postMessage({type:"save-managed-devices",devices:next}); setDeviceDraft({name:"",kind:"other",host:"",port:"17843",healthPath:"/health"});
        }}>Adicionar equipamento</button>
      </div>
      <div className="saved-schedules">
        <h3>Equipamentos cadastrados · {managedDevices.length}</h3>
        {managedDevices.length ? managedDevices.map(device=><div className="saved-schedule" key={device.id}>
          <div><strong>{device.name}</strong><small>{device.kind==="vmix"?"vMix":device.kind==="agent"?"Agente Shalom":"Outro serviço"} · {device.host}:{device.port}{device.healthPath}</small><small>Status: {device.lastStatus==="online"?"Online":device.lastStatus==="offline"?"Sem resposta":"Ainda não testado"}{device.lastCheckedAt?" · "+new Date(device.lastCheckedAt).toLocaleString("pt-BR"):""}</small>{device.lastError&&<small className="hint">{device.lastError}</small>}</div>
          <div className="actions"><button className="ghost" onClick={()=>postMessage({type:"test-managed-device",id:device.id})}>Testar</button><button className="danger" onClick={()=>{const next=managedDevices.filter(item=>item.id!==device.id);setManagedDevices(next);postMessage({type:"save-managed-devices",devices:next});}}>Excluir</button></div>
        </div>) : <p className="hint">Nenhum equipamento adicional cadastrado.</p>}
      </div>
      <p className="hint">Segurança: o gerenciador aceita somente IPv4 privados (10.x, 172.16–31.x e 192.168.x), limita a consulta a 4 segundos e não envia credenciais. A ponte PowerPoint atual continua local em 127.0.0.1; para controlá-la a partir de outro computador será necessário instalar um agente autenticado no computador do PowerPoint.</p>
      <h2>Conexões diretas atuais</h2>
      <p className="hint">Cadastre os IPs atuais. Como a rede usa DHCP, se algum endereço mudar, atualize aqui e salve novamente. O endereço 10.0.0.2 da interface Art-Net não deve ser colocado como IP da mesa, a menos que seja realmente o IP de controle da GrandMA2.</p>
      <label>IP da mesa GrandMA2 / computador grandMA2 onPC
        <input value={connectionSettings.grandmaIp} onChange={e => setConnectionSettings(v => ({...v, grandmaIp:e.target.value.trim()}))} placeholder="Ex.: 192.168.1.50" inputMode="decimal" />
      </label>
      <label>IP do computador que executa o vMix
        <input value={connectionSettings.vmixIp} onChange={e => setConnectionSettings(v => ({...v, vmixIp:e.target.value.trim()}))} placeholder="Ex.: 192.168.1.60" inputMode="decimal" />
      </label><label>Porta da API vMix<input type="number" min="1" max="65535" value={connectionSettings.vmixPort ?? "8088"} onChange={e => setConnectionSettings(v => ({...v, vmixPort:e.target.value}))} placeholder="8088" /></label><p className="hint">No computador do vMix, habilite a API/Web Controller nas configurações. Libere a porta escolhida no firewall do Windows para a rede local.</p>
      <div className="actions"><button className="primary" onClick={() => postMessage({type:"save-connection-settings", connectionSettings})}>Salvar endereços</button><button className="ghost" onClick={() => setConnectionSettings(blankConnections())}>Limpar campos</button></div>
      <div className="scheduler-section"><h3>Controle da transmissão vMix</h3><p className="hint">Status: {vmixStatus}. Consulte o estado antes de operar. Os botões enviam comandos diretamente ao vMix configurado.</p><div className="actions"><button className="ghost" onClick={() => postMessage({type:"test-vmix-connection"})}>Testar conexão</button><button className="ghost" onClick={() => postMessage({type:"vmix-status"})}>Atualizar status</button><button className="primary" onClick={() => postMessage({type:"vmix-start-stream"})}>Iniciar transmissão</button><button className="danger" onClick={() => postMessage({type:"vmix-stop-stream"})}>Parar transmissão</button></div></div>
      <details className="importbox" style={{marginTop:14}}>
        <summary style={{cursor:"pointer",fontWeight:700}}>Configurar acesso Telnet da GrandMA2</summary>
        <p className="hint">A ponte local precisa estar iniciada no computador que executa o SPresenter. A senha é opcional e, quando informada, é enviada somente à ponte e fica em memória enquanto o processo estiver rodando.</p>
        <label>Porta Telnet<input value={grandmaTelnetPort} onChange={e => setGrandmaTelnetPort(e.target.value)} inputMode="numeric" placeholder="30000" /></label>
        <label>Usuário Telnet
          <input autoComplete="username" value={grandmaTelnet.username} onChange={e => setGrandmaTelnet(v => ({...v, username:e.target.value}))} placeholder="Usuário dedicado da GrandMA2" />
        </label>
        <label>Senha Telnet
          <input type="password" autoComplete="current-password" value={grandmaTelnet.password} onChange={e => setGrandmaTelnet(v => ({...v, password:e.target.value}))} placeholder="Senha (opcional, se o usuário não tiver senha)" />
        </label>
        <div className="actions"><button className="primary" onClick={configureGrandmaBridge}>Configurar ponte local</button><button className="ghost" onClick={testGrandmaBridge}>Testar conexão</button></div>
        <p className="hint">Status: {grandmaBridgeStatus}</p>
        <label>Comando GrandMA2 (teste)
          <input value={grandmaCommand} onChange={e => setGrandmaCommand(e.target.value)} placeholder="List Group Thru 10" />
        </label>
        <button className="ghost" onClick={sendGrandmaCommand} disabled={!grandmaCommand.trim()}>Enviar comando</button>
        {grandmaResponse && <pre className="importbox" style={{whiteSpace:"pre-wrap",maxHeight:220,overflow:"auto"}}>{grandmaResponse}</pre>}
        <p className="hint">Este campo é para consultas e diagnóstico (por exemplo, List Group Thru 10). Para colocar uma cena ao vivo, selecione-a no Estúdio e use o botão COLOCAR CENA NO AR, que solicita confirmação, grava o Cue 1 e envia Go pela ponte Telnet.</p>
        
        <div className="scheduler-section"><h3>Biblioteca da GrandMA2</h3><p className="hint">Consulta o show carregado na mesa. Os resultados são exibidos abaixo; a quantidade depende dos objetos existentes e das permissões do usuário.</p><button className="ghost" disabled={grandmaCatalogLoading} onClick={readGrandmaCatalog}>{grandmaCatalogLoading ? "Lendo show..." : "↻ Ler grupos, 12 tipos de preset, cenas e macros"}</button>{grandmaCatalog.map(item=><div className="importbox" key={item.name}><strong>{item.name}</strong><pre style={{whiteSpace:"pre-wrap",maxHeight:180,overflow:"auto"}}>{item.response}</pre></div>)}</div>
        <div className="scheduler-section"><h3>Importar biblioteca / XML da GrandMA2</h3>
          <p className="hint">Selecione vários XMLs exportados da GrandMA2 de uma só vez (Groups, Sequences/Cues, Presets, Fixtures, Effects, Macros e Pages). O leitor identifica objetos e detalhes dos grupos/cues, agrega os arquivos e mostra uma prévia local; não altera o show nem envia comandos à mesa.</p>
          <label>Arquivo XML da GrandMA2<input type="file" accept=".xml,text/xml,application/xml" multiple onChange={e => { void importGrandmaXml(e.target.files); e.currentTarget.value = ""; }} /></label>
          {grandmaImportStatus && <p className="hint">{grandmaImportStatus}</p>}
          {grandmaImportedXmlName && <><strong>{grandmaImportedXmlName}</strong><p className="hint">{grandmaImportedObjects.length} itens identificados (limite de prévia: 500).</p>
            {grandmaImportedObjects.length > 0 && <div className="importbox" style={{maxHeight:260,overflow:"auto"}}><table style={{width:"100%",borderCollapse:"collapse"}}><thead><tr><th style={{textAlign:"left"}}>Tipo</th><th style={{textAlign:"left"}}>Nome</th><th style={{textAlign:"left"}}>Nº / ID</th><th style={{textAlign:"left"}}>Detalhes / arquivo</th></tr></thead><tbody>{grandmaImportedObjects.slice(0,120).map((item,index)=><tr key={index}><td>{item.kind}</td><td>{item.name}</td><td>{item.number}</td><td>{item.detail || ""}</td></tr>)}</tbody></table>{grandmaImportedObjects.length>120 && <p className="hint">Mostrando os primeiros 120 itens.</p>}</div>}
            {grandmaImportedObjects.some(item => item.kind === "Grupo") && <button className="primary" style={{marginTop:10}} onClick={() => {
              const importedGroups = grandmaImportedObjects.filter(item => item.kind === "Grupo" && /^\d+$/.test(item.number));
              if (!importedGroups.length) { setGrandmaImportStatus("Nenhum grupo com número válido foi encontrado."); return; }
              setLightingGroups(current => importedGroups.map(item => {
                const existing = current.find(group => group.grandmaGroup === item.number);
                return existing
                  ? { ...existing, id:"ma-group-"+item.number, name:item.name, grandmaGroup:item.number }
                  : { id:"ma-group-"+item.number, name:item.name, grandmaGroup:item.number, intensity:0, color:"#ffffff", movement:"fixed", colorBehavior:"static", speed:30, strobe:0 };
              }));
              setGrandmaImportStatus(importedGroups.length + " grupos da GrandMA2 carregados no Estúdio de Iluminação. Intensidade/cor/movimento começam neutros; nada foi enviado à mesa.");
              setTab("lighting");
            }}>Carregar grupos no Estúdio de Iluminação</button>}
          </>}
          <p className="hint">Importe os arquivos XML separados em uma única seleção. O export SHALOM_SEQUENCES.xml também pode conter valores de CueData e referências a presets; essas referências não são contabilizadas como presets exportados. Arquivos .show binários e ZIP ainda exigem uma etapa própria de extração/conversão.</p>
        </div>
        <div className="scheduler-section"><h3>Enviar uma cena salva do Estúdio de Iluminação</h3><p className="hint">Selecione uma cena montada no Estúdio. Cada grupo envia os presets reais mapeados (por exemplo: Group 3 At Preset 4.11), grava o resultado em Cue 1 da Sequence escolhida e executa Go após sua confirmação. A prévia de cor/intensidade do simulador não substitui presets programados na mesa.</p><label>Cena salva<select value={grandmaSelectedLightingSceneId} onChange={e=>{setGrandmaSelectedLightingSceneId(e.target.value);const selected=lightingScenes.find(scene=>scene.id===e.target.value);if(selected){setGrandmaSceneName(selected.name);}}}><option value="">Selecione uma cena...</option>{lightingScenes.map(scene=><option key={scene.id} value={scene.id}>{scene.name}</option>)}</select></label><label>Número da Sequence para gravar<input value={grandmaSequenceNumber} onChange={e=>setGrandmaSequenceNumber(e.target.value)} inputMode="numeric"/></label><button className="primary" disabled={!lightingScenes.length} onClick={sendSavedLightingSceneToGrandma}>{grandmaPendingLightingSceneId===grandmaSelectedLightingSceneId && grandmaSelectedLightingSceneId ? "CONFIRMAR E COLOCAR NO AR" : "COLOCAR CENA NO AR"}</button>{grandmaPendingLightingSceneId===grandmaSelectedLightingSceneId && grandmaSelectedLightingSceneId && <div className="importbox"><strong>Confirme a execução ao vivo</strong><p>A cena será aplicada aos grupos configurados, gravada no Cue 1 da Sequence {grandmaSequenceNumber} e executada imediatamente. Se o Cue 1 já existir, ele será substituído. Isso pode alterar os refletores ao vivo.</p><button className="ghost" onClick={()=>{setGrandmaPendingLightingSceneId("");setGrandmaBridgeStatus("Execução cancelada.");}}>Cancelar</button></div>}<p className="hint">A prévia do plugin é apenas uma simulação. Movimento, onda, ciclo, pulso, perseguição e estrobo ainda exigem programação de efeitos/presets na GrandMA2; não serão simulados como se já estivessem programados.</p></div><div className="scheduler-section"><h3>Cadastrar cena e preset na GrandMA2</h3><p className="hint">Prepare os aparelhos e valores no Programmer. O plugin consulta os endereços antes de gravar. Não executa Go nem coloca a cena no ar.</p><label>Número da Sequence<input value={grandmaSequenceNumber} onChange={e=>setGrandmaSequenceNumber(e.target.value)} inputMode="numeric" /></label><label>Nome da cena / preset<input value={grandmaSceneName} onChange={e=>setGrandmaSceneName(e.target.value)} /></label><label style={{display:"flex",alignItems:"center",gap:8}}><input type="checkbox" checked={grandmaSavePreset} onChange={e=>setGrandmaSavePreset(e.target.checked)} /> Cadastrar também um preset</label>{grandmaSavePreset && <div className="twocol"><label>Tipo de preset<select value={grandmaPresetType} onChange={e=>setGrandmaPresetType(e.target.value)}><option value="1">1 · Dimmer</option><option value="2">2 · Position</option><option value="3">3 · Gobo</option><option value="4">4 · Color</option><option value="5">5 · Beam</option><option value="6">6 · Focus</option><option value="7">7 · Shapers</option><option value="8">8 · Video</option><option value="9">9 · Control</option><option value="10">10 · Sound</option><option value="11">11 · Media</option><option value="12">12 · 3D</option></select></label><label>Número do preset<input value={grandmaPresetNumber} onChange={e=>setGrandmaPresetNumber(e.target.value)} inputMode="numeric" /></label></div>}<button className="primary" onClick={createGrandmaScene}>Verificar e cadastrar na GrandMA2</button></div>
      </details>
      <p className="hint">Esses endereços ficam salvos no armazenamento do plugin. Ainda será necessário configurar/validar a comunicação entre as redes; cadastrar o IP não cria rota de rede automaticamente.</p>
    </section>
    <section className="card">
      <small>INTEGRAÇÃO SPRESENTER</small><h2>Camadas e saída</h2>
      <label>Saída<select value={output} onChange={e => setOutput(e.target.value)}>{outputs.map(o => <option key={o.index} value={String(o.index)}>{o.name || "Saída " + o.index} (#{o.index})</option>)}</select></label>
      <label>Camada Conteúdo<select value={contentLayer} onChange={e => setContentLayer(e.target.value)}>{layerOptions}</select></label>
      <label>Camada Fundo<select value={backgroundLayer} onChange={e => setBackgroundLayer(e.target.value)}>{layerOptions}</select></label>
      <label>Importar texto da camada<select value={captureLayer} onChange={e => setCaptureLayer(e.target.value)}>{layerOptions}</select></label>
      <p className="hint">A seleção da Bíblia nativa é importada após o versículo ser colocado ao vivo. A API pública documentada não expõe leitura direta da lista interna de traduções e versículos.</p>
      <button className="primary" onClick={() => postMessage({ type: "open-bible" })}>Abrir painel Bíblia</button>
    </section></>}
    {youtubeEmbedUrl && <section className="card"><div className="actions" style={{justifyContent:"space-between"}}><h2>Player do YouTube</h2><button className="ghost" onClick={()=>{setYoutubeEmbedUrl("");setYoutubePlaybackStatus("Player fechado");}}>Fechar player</button></div><p className="hint">{youtubePlaybackStatus}</p><div id="shalom-youtube-player" style={{width:"100%",aspectRatio:"16 / 9",borderRadius:12,overflow:"hidden"}} /></section>}
    <footer>SHALOM COMUNIDADE CRISTÃ <span>•</span> v0.4.0</footer>
  </main>;
}
