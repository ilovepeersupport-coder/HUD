'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike> & { length: number };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const w = window as Window & {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function useSpeechRecognition(options?: {
  onFinal?: (transcript: string) => void;
  lang?: string;
  /** When true, recognition auto-restarts after natural end (wake-word mode). */
  continuousListen?: boolean;
}) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [error, setError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const intentionalStopRef = useRef(false);
  const onFinalRef = useRef(options?.onFinal);
  const continuousListenRef = useRef(Boolean(options?.continuousListen));
  onFinalRef.current = options?.onFinal;
  continuousListenRef.current = Boolean(options?.continuousListen);

  useEffect(() => {
    setSupported(Boolean(getSpeechRecognitionCtor()));
  }, []);

  const stop = useCallback(() => {
    intentionalStopRef.current = true;
    const recognition = recognitionRef.current;
    if (recognition) {
      try {
        recognition.stop();
      } catch {
        // ignore
      }
    }
    setListening(false);
  }, []);

  const start = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setError('Speech recognition is not supported in this browser.');
      setSupported(false);
      return;
    }

    setError(null);
    intentionalStopRef.current = false;

    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
    }

    const recognition = new Ctor();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = options?.lang ?? 'en-US';

    recognition.onresult = (event) => {
      let interim = '';
      let finalText = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        const piece = result[0]?.transcript ?? '';
        if (result.isFinal) {
          finalText += `${piece} `;
        } else {
          interim += piece;
        }
      }
      setInterimTranscript(interim.trim());
      const cleanedFinal = finalText.trim();
      if (cleanedFinal) {
        onFinalRef.current?.(cleanedFinal);
        setInterimTranscript('');
      }
    };

    recognition.onerror = (event) => {
      if (event.error === 'aborted' || event.error === 'no-speech') {
        return;
      }
      setError(event.error || 'Speech recognition error');
      setListening(false);
    };

    recognition.onend = () => {
      setListening(false);
      if (!intentionalStopRef.current && continuousListenRef.current) {
        // Auto-restart for always-listening wake-word mode
        window.setTimeout(() => {
          if (intentionalStopRef.current || !continuousListenRef.current) return;
          try {
            recognition.start();
            setListening(true);
          } catch {
            // ignore restart races
          }
        }, 250);
      }
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
      setListening(true);
    } catch {
      setError('Unable to start speech recognition.');
      setListening(false);
    }
  }, [options?.lang]);

  useEffect(() => {
    return () => {
      intentionalStopRef.current = true;
      try {
        recognitionRef.current?.abort();
      } catch {
        // ignore
      }
    };
  }, []);

  return {
    supported,
    listening,
    interimTranscript,
    error,
    start,
    stop,
    clearInterim: () => setInterimTranscript(''),
  };
}

export function speakJarvis(text: string, muted: boolean): void {
  if (muted || typeof window === 'undefined' || !window.speechSynthesis || !text.trim()) {
    return;
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text.trim());
    utterance.rate = 0.96;
    utterance.pitch = 0.95;
    utterance.volume = 0.9;

    const voices = window.speechSynthesis.getVoices();
    const preferred =
      voices.find((v) => /en(-|_)?(us|gb)/i.test(v.lang) && /male|daniel|alex|google uk/i.test(v.name)) ||
      voices.find((v) => /en(-|_)?(us|gb)/i.test(v.lang)) ||
      voices[0];
    if (preferred) {
      utterance.voice = preferred;
    }
    window.speechSynthesis.speak(utterance);
  } catch {
    // Ignore speech synthesis failures silently
  }
}
