"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Cpu } from "lucide-react";
import { CHARACTERS, getCharacter, type Character } from "@/lib/characters";
import { containerClass } from "@/lib/cn";
import { getUser, login, type LocalUser } from "@/lib/auth";
import { loadChat, saveChat } from "@/lib/storage";
import { useCoinsStore } from "@/lib/coinsStore";
import { decodeSharedCharacterHash } from "@/lib/shareCardUrl";
import { saveCustomCompanionDB } from "@/lib/db";
import { emitVaultUpdated, useFirebaseCloudSync } from "@/lib/firebaseSync";
import { dismissProactive, startProactiveWatcher, type ProactivePing } from "@/lib/proactiveIdle";
import { SiteHeader } from "@/components/site-header";
import { CandySidebar } from "@/components/CandySidebar";
import { MobileBottomNav } from "@/components/MobileBottomNav";
import VelvetExploreShowcase from "@/components/VelvetExploreShowcase";
import { NeonErrorBoundary } from "@/components/NeonErrorBoundary";
import { SupporterBanner } from "@/components/SupporterBanner";
import { InstallPrompt, installPromptOverlapsComposer } from "@/components/InstallPrompt";
import StatusOnboarding from "@/components/StatusOnboarding";
import { migrateLegacyState } from "@/lib/migrateStorage";

function LoadingPanel() {
  return <div role="status" className="rounded-2xl border border-white/10 bg-[#19121f] p-8 text-sm text-[#c6b5cf]">Opening your atelier…</div>;
}

const CharacterRoster = dynamic(() => import("@/components/CharacterRoster").then(m => m.CharacterRoster), { loading: LoadingPanel });
const CollectionGalleryView = dynamic(() => import("@/components/CollectionAndPrivateViews").then(m => m.CollectionGalleryView), { loading: LoadingPanel });
const PrivateContentView = dynamic(() => import("@/components/CollectionAndPrivateViews").then(m => m.PrivateContentView), { loading: LoadingPanel });
const LiveUpdateBanner = dynamic(() => import("@/components/LiveUpdateBanner").then(m => m.LiveUpdateBanner), { ssr: false });
const DesktopAutoUpdater = dynamic(() => import("@/components/DesktopAutoUpdater").then(m => m.DesktopAutoUpdater), { ssr: false });
const ProactiveToast = dynamic(() => import("@/components/ProactiveToast").then(m => m.ProactiveToast), { ssr: false });
const CharacterProfile = dynamic(() => import("@/components/CharacterProfile").then(m => m.CharacterProfile), { loading: LoadingPanel });
const CharacterChat = dynamic(() => import("@/components/CharacterChat").then(m => m.CharacterChat), { loading: LoadingPanel });
const CreateGirlWizard = dynamic(() => import("@/components/CreateGirlWizard").then(m => m.CreateGirlWizard), { loading: LoadingPanel });
const DiscoverSwipe = dynamic(() => import("@/components/DiscoverSwipe"), { loading: LoadingPanel });
const ShortsFeed = dynamic(() => import("@/components/ShortsFeed").then(m => m.ShortsFeed), { loading: LoadingPanel });
const GroupChat = dynamic(() => import("@/components/GroupChat").then(m => m.GroupChat), { loading: LoadingPanel });
const DualGirlChat = dynamic(() => import("@/components/DualGirlChat").then(m => m.DualGirlChat), { loading: LoadingPanel });
const BlindfoldJoi = dynamic(() => import("@/components/BlindfoldJoi").then(m => m.BlindfoldJoi), { loading: LoadingPanel });
const GoonRoom = dynamic(() => import("@/components/GoonRoom").then(m => m.GoonRoom), { loading: LoadingPanel });
const RouletteRoom = dynamic(() => import("@/components/RouletteRoom").then(m => m.RouletteRoom), { loading: LoadingPanel });
const StripRoulette = dynamic(() => import("@/components/StripRoulette").then(m => m.StripRoulette), { loading: LoadingPanel });
const EdgeTimer = dynamic(() => import("@/components/EdgeTimer").then(m => m.EdgeTimer), { loading: LoadingPanel });
const SpicyScenarioSimulator = dynamic(() => import("@/components/SpicyScenarioSimulator").then(m => m.SpicyScenarioSimulator), { loading: LoadingPanel });
const TributeBrowser = dynamic(() => import("@/components/TributeBrowser").then(m => m.TributeBrowser), { loading: LoadingPanel });
const StoryPackBrowser = dynamic(() => import("@/components/content/StoryPackBrowser").then(m => m.StoryPackBrowser), { loading: LoadingPanel });
const JoiBrowser = dynamic(() => import("@/components/content/JoiBrowser").then(m => m.JoiBrowser), { loading: LoadingPanel });
const CardImport = dynamic(() => import("@/components/CardImport").then(m => m.CardImport), { loading: LoadingPanel });
const ShareImport = dynamic(() => import("@/components/ShareImport").then(m => m.ShareImport), { loading: LoadingPanel });
const UserLounge = dynamic(() => import("@/components/UserLounge").then(m => m.UserLounge), { loading: LoadingPanel });
const VaultPanel = dynamic(() => import("@/components/VaultPanel").then(m => m.VaultPanel), { loading: LoadingPanel });
const MyGirlsHub = dynamic(() => import("@/components/MyGirlsHub").then(m => m.MyGirlsHub), { loading: LoadingPanel });
const CoinWallet = dynamic(() => import("@/components/CoinWallet").then(m => m.CoinWallet), { loading: LoadingPanel });
const LegalPages = dynamic(() => import("@/components/LegalPages").then(m => m.LegalPages), { loading: LoadingPanel });
const AdvancedMediaSettings = dynamic(() => import("@/components/AdvancedMediaSettings").then(m => m.AdvancedMediaSettings), { loading: LoadingPanel });
const MediaStudioModal = dynamic(() => import("@/components/MediaStudioModal"), { loading: LoadingPanel });
const DownloadDesktopView = dynamic(() => import("@/components/DownloadDesktopView").then(m => m.DownloadDesktopView), { loading: LoadingPanel });
const SettingsAndBackupDrawer = dynamic(() => import("@/components/SettingsAndBackupDrawer").then(m => m.SettingsAndBackupDrawer), { loading: LoadingPanel });
const Penthouse3DSuite = dynamic(() => import("@/components/Penthouse3DSuite").then(m => m.Penthouse3DSuite), { loading: LoadingPanel });
const Joi3DStage = dynamic(() => import("@/components/Joi3DStage").then(m => m.Joi3DStage), { loading: LoadingPanel });

export type ShellRouteView =
  | "home"
  | "discover"
  | "tinder"
  | "chat"
  | "profile"
  | "girls"
  | "romance"
  | "group"
  | "dual"
  | "shorts"
  | "collection"
  | "gallery"
  | "private"
  | "create"
  | "studio"
  | "download"
  | "blindfold"
  | "room"
  | "roulette"
  | "strip"
  | "edge"
  | "scenario"
  | "tribute"
  | "packs"
  | "joi"
  | "import"
  | "share"
  | "lounge"
  | "vault"
  | "my-girls"
  | "wallet"
  | "advanced"
  | "terms"
  | "privacy"
  | "safety"
  | "penthouse"
  | "joi3d";

const ENABLE_3D = process.env.NEXT_PUBLIC_ENABLE_3D === "true";

function ComingSoon3DCard({ onBack }: { onBack: () => void }) {
  return (
    <div className="mx-auto my-8 max-w-md neon-border-sweep">
      <div className="neon-sweep-inner p-6 text-center space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[#00f5ff]/50 bg-[#00f5ff]/15 text-[#00f5ff]">
          <Cpu className="h-6 w-6" />
        </div>
        <h2 className="text-xl font-extrabold text-[#f7f7fc] neon-text-glow">
          3D Penthouse — Coming Soon for Desktop GPU
        </h2>
        <p className="text-xs text-[#a6a6c4] leading-relaxed">
          Real-time WebGPU 3D suites and volumetric companions require Local Ultra hardware acceleration.
          Download the VelvetMotion Desktop App for early GPU access.
        </p>
        <div className="flex flex-col sm:flex-row gap-2 justify-center pt-1">
          <Link href="/download/" className="rounded-full neon-btn-primary px-5 py-2.5 text-xs font-bold text-white">
            ⚡ Get Desktop App
          </Link>
          <button
            type="button"
            onClick={onBack}
            className="rounded-full border border-white/15 px-5 py-2.5 text-xs font-semibold text-[#a6a6c4] hover:text-white"
          >
            Back to Explore
          </button>
        </div>
      </div>
    </div>
  );
}

export function AppShell({ initialView = "home" }: { initialView?: ShellRouteView }) {
  const pathname = usePathname() || "/";
  const [view, setView] = useState<ShellRouteView>(initialView);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [customCharacter, setCustomCharacter] = useState<Character | null>(null);
  const [romanceMode, setRomanceMode] = useState(false);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [tag, setTag] = useState<string | null>(null);
  const [adult, setAdult] = useState<boolean | null>(null);
  const [user, setUser] = useState<LocalUser | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [studioModalOpen, setStudioModalOpen] = useState(false);
  const [proactive, setProactive] = useState<ProactivePing | null>(null);
  const [dualPair, setDualPair] = useState<{ a: string; b: string } | null>(null);
  const [sharedImportPreview, setSharedImportPreview] = useState<{
    character?: Character;
    error?: string;
  } | null>(null);

  const { refresh: refreshCoins } = useCoinsStore();
  useFirebaseCloudSync();
  const [bossPinLocked, setBossPinLocked] = useState(false);
  const [bossPinInput, setBossPinInput] = useState("");
  const [bossPinError, setBossPinError] = useState(false);
  const toggleMenu = useCallback(() => setMenuOpen((o) => !o), []);

  useEffect(() => {
    const checkPinLock = () => {
      try {
        const pin = localStorage.getItem("vm-boss-pin") || "";
        if (pin.length === 4) {
          setBossPinInput("");
          setBossPinError(false);
          setBossPinLocked(true);
        }
      } catch {
        /* ignore */
      }
    };
    const onRestore = () => checkPinLock();
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "h") {
        e.preventDefault();
        window.dispatchEvent(new Event("vm:boss-key-mute"));
        checkPinLock();
      }
    };
    window.addEventListener("vm:boss-key-restore", onRestore);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("vm:boss-key-restore", onRestore);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  useEffect(() => {
    setView(initialView);
  }, [initialView]);

  useEffect(() => {
    try {
      (window as unknown as { __VM_HYDRATED__?: boolean }).__VM_HYDRATED__ = true;
    } catch {
      /* ignore */
    }
    migrateLegacyState();
    try {
      const params = new URLSearchParams(window.location.search);
      // Query parameters must never silently bypass the adult confirmation gate.
      setAdult(localStorage.getItem("velvet-age") === "true");
      const qView = params.get("view") as ShellRouteView | null;
      if (qView && pathname === "/") setView(qView);
      const qId = params.get("companion") || params.get("id");
      if (qId) {
        const resolved = getCharacter(qId);
        setSelectedId(resolved ? resolved.id : qId);
      }

      // Phase 8 #8: Auto-open import preview modal if URL hash contains #import=<compressed>
      if (window.location.hash && window.location.hash.includes("import=")) {
        const hashPart = window.location.hash.split("import=")[1] || "";
        void decodeSharedCharacterHash(hashPart).then((res) => {
          if (res.ok) setSharedImportPreview({ character: res.character });
          else setSharedImportPreview({ error: res.error });
        });
      }
    } catch {
      setAdult(false);
    }

    // Never trap visitors on an auth gate — create instant silent guest session if none exists
    const existing = getUser();
    if (existing) {
      setUser(existing);
    } else {
      const guest = login(`guest${Date.now().toString(36).slice(-4)}`);
      setUser(guest);
    }
  }, [pathname]);

  useEffect(() => {
    if (!user) return;
    return startProactiveWatcher(
      () => {
        if (selectedId) {
          const found = customCharacter?.id === selectedId ? customCharacter : getCharacter(selectedId);
          if (found) return found;
        }
        return CHARACTERS[0] || null;
      },
      (ping) => setProactive(ping),
    );
  }, [customCharacter, selectedId, user]);

  const selected =
    customCharacter?.id === selectedId
      ? customCharacter
      : (selectedId ? getCharacter(selectedId) : undefined) ?? CHARACTERS[0] ?? null;

  const openChatById = (id: string, scenarioPrompt?: string, incomingNote?: string) => {
    const found = getCharacter(id);
    if (found) setCustomCharacter(found);
    if (scenarioPrompt?.trim()) {
      const prev = loadChat(id);
      const base = prev.length ? prev : found ? [{ role: "assistant" as const, content: found.initialMessage }] : [];
      saveChat(id, [
        ...base,
        { role: "assistant", content: `*Scenario:* ${scenarioPrompt.trim()}\n\n“Right here inside the scene with you.”` },
      ]);
    } else if (incomingNote?.trim()) {
      const prev = loadChat(id);
      if (!prev.some((m) => m.content === incomingNote.trim())) {
        const base = prev.length ? prev : found ? [{ role: "assistant" as const, content: found.initialMessage }] : [];
        saveChat(id, [...base, { role: "assistant", content: incomingNote.trim() }]);
      }
    }
    setSelectedId(id);
    setRomanceMode(false);
    setView("chat");
  };

  const navigate = (next: string) => {
    setMenuOpen(false);
    if (next === "gallery") setView("collection");
    else if (next === "tinder") setView("discover");
    else setView(next as ShellRouteView);
    if (typeof window !== "undefined") window.scrollTo({ top: 0 });
  };

  const lastSearchRef = useRef<string | null>(null);
  const hadQueryViewRef = useRef(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const syncFromLocation = () => {
      const searchStr = window.location.search || "";
      if (lastSearchRef.current === searchStr) return;
      const isInitial = lastSearchRef.current === null;
      lastSearchRef.current = searchStr;
      const params = new URLSearchParams(searchStr);
      const qView = params.get("view") as ShellRouteView | null;
      const qId = params.get("companion") || params.get("id");
      if (window.location.pathname === "/") {
        if (qView) {
          hadQueryViewRef.current = true;
          setView(qView);
        } else if (!isInitial && hadQueryViewRef.current) {
          hadQueryViewRef.current = false;
          setView("home");
        }
      }
      if (qId) {
        const resolved = getCharacter(qId);
        setSelectedId(resolved ? resolved.id : qId);
      }
    };

    const origPush = window.history.pushState.bind(window.history);
    const origReplace = window.history.replaceState.bind(window.history);
    const emit = () => queueMicrotask(syncFromLocation);
    window.history.pushState = function pushState(...args) {
      origPush(...args);
      emit();
    };
    window.history.replaceState = function replaceState(...args) {
      origReplace(...args);
      emit();
    };
    window.addEventListener("popstate", emit);
    syncFromLocation();
    return () => {
      window.history.pushState = origPush;
      window.history.replaceState = origReplace;
      window.removeEventListener("popstate", emit);
    };
  }, [pathname]);

  if (adult === null) {
    return (
      <main
        id="vm-boot-shell"
        className="min-h-screen bg-[#0e0a12] text-[#f7f7fc] flex items-center justify-center p-6"
      >
        <div className="max-w-sm w-full rounded-3xl border border-white/10 bg-[#19121f]/95 p-8 text-center space-y-3 shadow-2xl">
          <div className="text-4xl font-display font-black bg-gradient-to-r from-[#ff1e8e] to-[#00f5ff] bg-clip-text text-transparent">
            V
          </div>
          <p className="text-base font-bold tracking-tight text-white">VelvetMotion AI</p>
          <p className="text-xs text-[#c6b5cf]">Opening your atelier…</p>
          <div id="vm-boot-fallback" style={{ display: "none" }} className="pt-4 space-y-3 border-t border-white/10">
            <p id="vm-boot-error" className="text-xs text-rose-300 leading-relaxed" />
            <div className="flex flex-col gap-2">
              <button
                id="vm-boot-reload"
                type="button"
                className="w-full rounded-xl neon-btn-primary py-2.5 text-xs font-bold text-white"
              >
                Reload VelvetMotion
              </button>
              <button
                id="vm-boot-reset"
                type="button"
                className="w-full rounded-xl border border-white/15 bg-white/5 py-2 text-xs text-zinc-200 hover:bg-white/10"
              >
                Clear Cache &amp; Reload
              </button>
            </div>
          </div>
        </div>
      </main>
    );
  }

  if (!adult) {
    return (
      <main id="main-content" className="min-h-screen bg-[#05050a] text-white relative overflow-hidden">
        <div className="absolute inset-0 blur-md scale-105 opacity-60 pointer-events-none">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-3">
            {CHARACTERS.slice(0, 8).map((c) => (
              <img key={c.id} src={c.avatar} alt="" className="aspect-[2/3] w-full object-cover object-top rounded-2xl" />
            ))}
          </div>
        </div>
        <div className="absolute inset-0 bg-[#05050a]/75 backdrop-blur-md" />
        <div className="relative z-10 flex items-center justify-center min-h-screen p-6">
          <div className="max-w-md w-full neon-border-sweep">
            <div className="neon-sweep-inner p-8 text-center space-y-4">
              <div className="text-5xl font-display font-black bg-gradient-to-r from-[#ff1e8e] to-[#00f5ff] bg-clip-text text-transparent neon-text-glow">
                V
              </div>
              <h1 className="text-3xl font-black text-white neon-text-glow">VelvetMotion AI</h1>
              <p className="text-sm text-[#a6a6c4] leading-relaxed">
                A private-first AI companion studio for adults. Local and selected cloud AI options; review our privacy policy before sharing chats or images.
              </p>
              <div className="flex gap-4 justify-center text-xs text-[#a6a6c4]">
                <Link href="/terms/" className="underline hover:text-[#00f5ff]">Terms</Link>
                <Link href="/privacy/" className="underline hover:text-[#00f5ff]">Privacy</Link>
                <Link href="/policy/" className="underline hover:text-[#00f5ff]">18+ Policy</Link>
              </div>
              <button
                type="button"
                onClick={() => {
                  try {
                    localStorage.setItem("velvet-age", "true");
                  } catch {
                    /* ignore */
                  }
                  setAdult(true);
                }}
                className="w-full py-3.5 rounded-2xl neon-btn-primary text-sm font-extrabold text-white"
              >
                I am 18+ — Enter VelvetMotion
              </button>
            </div>
          </div>
        </div>
      </main>
    );
  }

  const suppressFooter =
    pathname.startsWith("/chat") ||
    pathname.startsWith("/group") ||
    pathname.startsWith("/shorts") ||
    view === "chat" ||
    view === "group" ||
    view === "shorts";

  return (
    <div className={view === "shorts" ? "h-[100dvh] overflow-hidden bg-[#08080e] text-[#f7f7fc]" : "min-h-screen bg-[#08080e] text-[#f7f7fc] pb-16 lg:pb-0"}>
      <SiteHeader
        view={view}
        menuOpen={menuOpen}
        onToggleMenu={toggleMenu}
        onNavigate={navigate}
        onUserChange={setUser}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <div className="flex">
        <CandySidebar active={view} onNavigate={navigate} onOpenSettings={() => setSettingsOpen(true)} />

        <main
          id="main-content"
          aria-hidden={menuOpen || undefined}
          className={
            view === "home"
              ? "flex-1 min-w-0"
              : view === "shorts"
                ? "flex h-[calc(100dvh-3.5rem-4.4rem)] min-h-0 min-w-0 flex-1 flex-col overflow-hidden px-3 py-2 sm:px-4 lg:h-[calc(100dvh-3.5rem)]"
                : containerClass + (suppressFooter ? " flex-1 py-2 min-w-0" : " flex-1 py-6 min-w-0")
          }
        >
          <div className="px-3 pt-2">
            <StatusOnboarding />
          </div>
          {view === "home" && <VelvetExploreShowcase />}

          {(view === "girls" || view === "romance") && (
            <CharacterRoster
              romanceMode={romanceMode}
              query={query}
              category={category}
              tag={tag}
              onQuery={setQuery}
              onCategory={(v) => {
                setCategory(v);
                setTag(null);
              }}
              onTag={setTag}
              onSelect={(c) => {
                setCustomCharacter(c);
                setSelectedId(c.id);
                setView("profile");
              }}
              onBack={() => setView("home")}
            />
          )}

          {view === "profile" && selected && (
            <CharacterProfile
              key={selected.id}
              character={selected}
              romanceMode={romanceMode}
              onBack={() => setView("girls")}
              onChat={() => setView("chat")}
              onUpdate={setCustomCharacter}
              onStudio={() => setStudioModalOpen(true)}
              onTag={(t) => {
                setTag(t);
                setCategory("All");
                setView("girls");
              }}
            />
          )}

          {view === "chat" && selected && (
            <NeonErrorBoundary label="Chat Command Center" onReset={() => setView("home")}>
              <CharacterChat
                character={selected}
                romanceMode={romanceMode}
                onBack={() => setView("home")}
                onSelectCompanion={(c) => {
                  setCustomCharacter(c);
                  setSelectedId(c.id);
                }}
              />
            </NeonErrorBoundary>
          )}

          {(view === "discover" || view === "tinder") && (
            <NeonErrorBoundary label="Discover" onReset={() => setView("home")}>
              <DiscoverSwipe
                onHome={() => setView("home")}
                onMatch={(c) => {
                  setCustomCharacter(c);
                  setSelectedId(c.id);
                  setView("chat");
                }}
                onStartChat={(profile, opener) => openChatById(profile.id, undefined, opener)}
              />
            </NeonErrorBoundary>
          )}

          {view === "group" && (
            <NeonErrorBoundary label="2-on-1 Group Drama" onReset={() => setView("home")}>
              <GroupChat onHome={() => setView("home")} />
            </NeonErrorBoundary>
          )}

          {view === "dual" && (
            <DualGirlChat onHome={() => setView("home")} initialGirlAId={dualPair?.a} initialGirlBId={dualPair?.b} />
          )}

          {view === "shorts" && (
            <NeonErrorBoundary label="Velvet Shorts 2.0" onReset={() => setView("home")}>
              <ShortsFeed onHome={() => setView("home")} onChat={(id) => openChatById(id)} />
            </NeonErrorBoundary>
          )}

          {(view === "collection" || view === "gallery") && (
            <CollectionGalleryView onHome={() => setView("home")} onOpenStudio={() => setView("studio")} />
          )}

          {view === "private" && (
            <PrivateContentView onHome={() => setView("home")} onOpenChat={(id) => openChatById(id)} />
          )}

          {view === "create" && (
            <CreateGirlWizard
              onHome={() => setView("home")}
              onDone={(c) => {
                setCustomCharacter(c);
                setSelectedId(c.id);
                setView("chat");
              }}
            />
          )}

          {view === "studio" && (
            <NeonErrorBoundary label="Pro Media Studio" onReset={() => setView("home")}>
              <MediaStudioModal
                isOpen={true}
                standalone={true}
                activeChatCompanionId={selected?.id}
                onClose={() => setView("home")}
                onDropIntoChat={(id, imgUrl, cap) => {
                  const prev = loadChat(id);
                  saveChat(id, [...prev, { role: "assistant", content: cap, imageUrl: imgUrl }]);
                  openChatById(id);
                }}
              />
            </NeonErrorBoundary>
          )}

          {view === "download" && <DownloadDesktopView />}
          {view === "blindfold" && <BlindfoldJoi onHome={() => setView("home")} onChat={(id) => openChatById(id)} />}
          {view === "room" && <GoonRoom onHome={() => setView("home")} onChat={openChatById} onOpenDual={(a, b) => { setDualPair({ a, b }); setView("dual"); }} />}
          {view === "roulette" && <RouletteRoom onHome={() => setView("home")} onChat={openChatById} />}
          {view === "strip" && <StripRoulette onHome={() => setView("home")} onChat={openChatById} />}
          {view === "edge" && <EdgeTimer onHome={() => setView("home")} />}
          {view === "scenario" && <SpicyScenarioSimulator onHome={() => setView("home")} onStartChat={(id, p) => openChatById(id, p)} />}
          {view === "tribute" && <TributeBrowser />}
          {view === "packs" && <StoryPackBrowser />}
          {view === "joi" && <JoiBrowser />}
          {view === "import" && <CardImport onHome={() => setView("home")} onOpen={(c) => { setCustomCharacter(c); setSelectedId(c.id); setView("chat"); }} />}
          {view === "share" && <ShareImport onHome={() => setView("home")} onImport={(c) => { setCustomCharacter(c); setSelectedId(c.id); setView("chat"); }} />}
          {view === "lounge" && <UserLounge onHome={() => setView("home")} />}
          {view === "vault" && <VaultPanel onHome={() => setView("home")} />}
          {view === "my-girls" && <MyGirlsHub onHome={() => setView("home")} onOpenChat={(c) => openChatById(c.id)} />}
          {view === "wallet" && <CoinWallet onHome={() => setView("home")} onCoinsChanged={refreshCoins} />}
          {view === "advanced" && <AdvancedMediaSettings onHome={() => setView("home")} />}
          {(view === "terms" || view === "privacy" || view === "safety") && <LegalPages page={view} onHome={() => setView("home")} />}

          {(view === "penthouse" || view === "joi3d") &&
            (ENABLE_3D ? (
              view === "penthouse" ? (
                <Penthouse3DSuite onHome={() => setView("home")} onOpenChat={openChatById} />
              ) : (
                <Joi3DStage onHome={() => setView("home")} onChat={openChatById} />
              )
            ) : (
              <ComingSoon3DCard onBack={() => setView("home")} />
            ))}

          {!suppressFooter && (
            <div className={view === "home" ? "mx-auto max-w-[1440px] px-4 sm:px-6 pb-8" : ""}>
              <div className={view === "home" ? "mt-2" : "mt-10"}>
                <SupporterBanner onOpenWallet={() => navigate("wallet")} />
              </div>
              <footer className="mt-6 border-t border-white/[0.08] pt-6 pb-4 flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-400">
                <span>VelvetMotion.ai · Independent companion studio · Fictional adults 18+ only</span>
                <div className="flex flex-wrap gap-4">
                  <Link href="/download/" className="text-[#ff5678] font-semibold hover:underline">Desktop App</Link>
                  <Link href="/terms/" className="hover:text-[#ff5678]">Terms</Link>
                  <Link href="/privacy/" className="hover:text-[#ff5678]">Privacy</Link>
                  <Link href="/policy/" className="hover:text-[#ff5678]">Safety &amp; 18+</Link>
                </div>
              </footer>
            </div>
          )}
        </main>
      </div>

      <MobileBottomNav active={view} onNavigate={navigate} />
      <InstallPrompt hidden={installPromptOverlapsComposer(view)} />
      <LiveUpdateBanner />
      <DesktopAutoUpdater />
      {settingsOpen && <SettingsAndBackupDrawer open onClose={() => setSettingsOpen(false)} />}

      {studioModalOpen && <NeonErrorBoundary label="Studio Modal" onReset={() => setStudioModalOpen(false)}>
        <MediaStudioModal isOpen activeChatCompanionId={view === "profile" || view === "chat" ? selected?.id : undefined} onClose={() => setStudioModalOpen(false)} />
      </NeonErrorBoundary>}

      {sharedImportPreview && (
        <div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/85 p-4 backdrop-blur-md">
          <div className="w-full max-w-sm neon-border-sweep">
            <div className="neon-sweep-inner p-6 text-center space-y-4">
              {sharedImportPreview.error ? (
                <>
                  <h2 className="text-lg font-extrabold text-rose-400">Share Link Blocked / Invalid</h2>
                  <p className="text-xs text-[#a6a6c4]">{sharedImportPreview.error}</p>
                  <button
                    type="button"
                    onClick={() => {
                      setSharedImportPreview(null);
                      window.history.replaceState(null, "", window.location.pathname);
                    }}
                    className="w-full rounded-full border border-white/15 py-2.5 text-xs font-bold text-white"
                  >
                    Dismiss
                  </button>
                </>
              ) : sharedImportPreview.character ? (
                <>
                  <span className="inline-block rounded-full border border-[#00f5ff]/50 bg-[#00f5ff]/15 px-3 py-0.5 text-[10px] font-black text-[#00f5ff]">
                    SHARED FICTIONAL 18+ COMPANION
                  </span>
                  <img
                    src={sharedImportPreview.character.avatar}
                    alt={sharedImportPreview.character.name}
                    className="mx-auto h-28 w-24 rounded-2xl object-cover object-top border border-[#ff1e8e]/60"
                  />
                  <div>
                    <h2 className="text-xl font-extrabold text-white">
                      {sharedImportPreview.character.name}, {sharedImportPreview.character.age}
                    </h2>
                    <p className="text-xs text-pink-200 mt-1">{sharedImportPreview.character.tagline}</p>
                  </div>
                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const c = sharedImportPreview.character!;
                        try {
                          const raw = localStorage.getItem("velvet-custom-girls");
                          const prev = raw ? JSON.parse(raw) : [];
                          localStorage.setItem("velvet-custom-girls", JSON.stringify([c, ...prev].slice(0, 40)));
                        } catch {}
                        void saveCustomCompanionDB(c.id, c as unknown as Record<string, unknown>);
                        emitVaultUpdated();
                        setCustomCharacter(c);
                        setSelectedId(c.id);
                        setSharedImportPreview(null);
                        window.history.replaceState(null, "", window.location.pathname);
                        setView("chat");
                      }}
                      className="w-full rounded-full neon-btn-primary py-2.5 text-xs font-extrabold text-white"
                    >
                      Import Companion &amp; Start Chat
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSharedImportPreview(null);
                        window.history.replaceState(null, "", window.location.pathname);
                      }}
                      className="w-full rounded-full border border-white/15 py-2 text-xs text-[#a6a6c4]"
                    >
                      Cancel
                    </button>
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </div>
      )}

      {proactive && (
        <ProactiveToast
          ping={proactive}
          onOpen={() => {
            openChatById(proactive.characterId, undefined, proactive.text);
            dismissProactive(proactive.at);
            setProactive(null);
          }}
          onDismiss={() => {
            dismissProactive(proactive.at);
            setProactive(null);
          }}
        />
      )}

      {bossPinLocked && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Workspace Locked"
          className="fixed inset-0 z-[120] flex items-center justify-center bg-[#05050a]/98 backdrop-blur-2xl p-6"
        >
          <div className="w-full max-w-xs rounded-3xl neon-glass p-6 text-center space-y-4">
            <h2 className="font-display text-lg font-extrabold text-[#f7f7fc]">VelvetMotion Locked</h2>
            <p className="text-xs text-[#a6a6c4]">Enter your 4-digit Boss-Key PIN to restore workspace.</p>
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              autoFocus
              value={bossPinInput}
              onChange={(e) => {
                const next = e.target.value.replace(/\D/g, "").slice(0, 4);
                setBossPinInput(next);
                setBossPinError(false);
                if (next.length === 4) {
                  try {
                    const expected = localStorage.getItem("vm-boss-pin") || "";
                    if (!expected || next === expected) {
                      setBossPinLocked(false);
                      setBossPinInput("");
                    } else {
                      setBossPinError(true);
                    }
                  } catch {
                    setBossPinLocked(false);
                  }
                }
              }}
              placeholder="••••"
              className="w-full rounded-2xl border border-[#00f5ff]/50 bg-[#05050a] px-4 py-3 text-center text-xl tracking-[0.6em] font-mono text-white outline-none"
            />
            {bossPinError && <p className="text-xs text-rose-400">Incorrect PIN</p>}
          </div>
        </div>
      )}
    </div>
  );
}
