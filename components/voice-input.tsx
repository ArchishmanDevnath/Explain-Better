"use client";

import { Mic, Square } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { track } from "@/lib/analytics";
import { WORDS_HARD_CAP } from "@/lib/constants";
import { VOICE_LANGUAGES, VOICE_MAX_SECONDS } from "@/lib/speech";

// Minimal types: the Web Speech API is not in every TypeScript DOM lib.
type RecognitionResult = { isFinal: boolean; 0: { transcript: string } };
type RecognitionEvent = { resultIndex: number; results: ArrayLike<RecognitionResult> };
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: RecognitionEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
};
type RecognitionCtor = new () => Recognition;

function getRecognition(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const noopSubscribe = () => () => {};

type Status = "idle" | "listening" | "denied" | "error";

/**
 * "Speak your answer": browser speech-to-text. We never receive audio; the
 * browser turns speech into text and we append it to the answer box.
 */
export function VoiceInput({
  wordCount,
  disabled,
  onText,
  onListened,
}: {
  wordCount: number;
  disabled?: boolean;
  /** Called with each finished phrase. */
  onText: (text: string) => void;
  /** Called with the seconds spent listening in a session. */
  onListened: (seconds: number) => void;
}) {
  // null on the server, then true/false in the browser.
  const supported = useSyncExternalStore(noopSubscribe, () => getRecognition() !== null, () => null);
  const [lang, setLang] = useState<string>(VOICE_LANGUAGES[0].code);
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState<string | null>(null);
  const [interim, setInterim] = useState("");
  const [elapsed, setElapsed] = useState(0);

  const recRef = useRef<Recognition | null>(null);
  const wantRef = useRef(false); // true until the person (or a limit) stops it
  const startedAtRef = useRef(0);
  const tickRef = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const onTextRef = useRef(onText);
  const onListenedRef = useRef(onListened);
  useEffect(() => {
    onTextRef.current = onText;
    onListenedRef.current = onListened;
  });

  function finish(nextStatus: Status = "idle", nextMessage: string | null = null) {
    wantRef.current = false;
    clearInterval(tickRef.current);
    const rec = recRef.current;
    recRef.current = null;
    if (rec) {
      rec.onend = null;
      try {
        rec.stop();
      } catch {
        // already stopped
      }
    }
    if (startedAtRef.current) {
      onListenedRef.current(Math.round((Date.now() - startedAtRef.current) / 1000));
      startedAtRef.current = 0;
    }
    setInterim("");
    setStatus(nextStatus);
    setMessage(nextMessage);
  }
  const finishRef = useRef(finish);
  useEffect(() => {
    finishRef.current = finish;
  });

  function begin() {
    const Ctor = getRecognition();
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = lang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (e) => {
      let pending = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const result = e.results[i];
        if (result.isFinal) onTextRef.current(result[0].transcript);
        else pending += result[0].transcript;
      }
      setInterim(pending);
    };
    rec.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        finishRef.current(
          "denied",
          "Microphone access is blocked. Allow it in your browser's site settings, or type instead.",
        );
      } else if (e.error === "network") {
        finishRef.current("error", "Voice needs an internet connection. Your text is safe; try again in a moment.");
      } else if (e.error === "audio-capture") {
        finishRef.current("error", "We couldn't find a microphone. You can type instead.");
      }
      // "no-speech" and "aborted": onend restarts if the person hasn't pressed Stop.
    };
    rec.onend = () => {
      // Chrome ends sessions after a silence: keep going until Stop.
      if (!wantRef.current) return;
      try {
        rec.start();
      } catch {
        finishRef.current();
      }
    };
    recRef.current = rec;
    try {
      rec.start();
    } catch {
      return finish("error", "Voice couldn't start. Please try again.");
    }
    wantRef.current = true;
    startedAtRef.current = Date.now();
    setElapsed(0);
    setStatus("listening");
    setMessage(null);
    tickRef.current = setInterval(() => {
      const seconds = Math.round((Date.now() - startedAtRef.current) / 1000);
      setElapsed(seconds);
      if (seconds >= VOICE_MAX_SECONDS) {
        finishRef.current("idle", "Stopped after 5 minutes. You can edit the text, or speak again.");
      }
    }, 1000);
    track("voice_used", { lang });
  }

  // Stop at the word limit.
  useEffect(() => {
    if (status === "listening" && wordCount >= WORDS_HARD_CAP) {
      finishRef.current("idle", `Stopped at ${WORDS_HARD_CAP} words, the limit for one answer.`);
    }
  }, [status, wordCount]);

  // Stop listening if the page is left.
  useEffect(
    () => () => {
      wantRef.current = false;
      clearInterval(tickRef.current);
      const rec = recRef.current;
      if (rec) {
        rec.onend = null;
        try {
          rec.abort();
        } catch {
          // ignore
        }
      }
    },
    [],
  );

  if (supported === null) return null;
  if (!supported) {
    return (
      <p className="px-1 text-sm text-muted-foreground">
        Voice works in Chrome, Edge and Android browsers.
      </p>
    );
  }

  const listening = status === "listening";
  const mm = Math.floor(elapsed / 60);
  const ss = String(elapsed % 60).padStart(2, "0");

  return (
    <div className="space-y-3 rounded-xl bg-secondary/60 p-3">
      <div className="flex flex-wrap items-center gap-2">
        {listening ? (
          <>
            <span className="flex items-center gap-2.5 text-sm font-medium tabular-nums" role="status" aria-live="polite">
              <span className="relative flex size-3" aria-hidden="true">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary/60" />
                <span className="relative inline-flex size-3 rounded-full bg-primary" />
              </span>
              Listening… {mm}:{ss}
            </span>
            <Button variant="outline" className="ml-auto" onClick={() => finish()}>
              <Square aria-hidden="true" className="size-3.5 fill-current" />
              Stop
            </Button>
          </>
        ) : (
          <>
            <Button variant="outline" onClick={begin} disabled={disabled}>
              <Mic aria-hidden="true" />
              Speak your answer
            </Button>
            <label htmlFor="voice-lang" className="sr-only">
              Voice language
            </label>
            <select
              id="voice-lang"
              value={lang}
              onChange={(e) => setLang(e.target.value)}
              className="h-11 rounded-xl border border-input bg-card px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {VOICE_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
          </>
        )}
      </div>
      {interim && <p className="animate-fade text-sm text-muted-foreground italic">{interim}</p>}
      {message && (
        <p className="text-sm" role="status">
          {message}
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        Your browser turns speech into text (Chrome and Edge use Google&apos;s or Microsoft&apos;s
        speech service). We never receive or store audio, only the text. You can edit it before
        submitting.
      </p>
    </div>
  );
}
