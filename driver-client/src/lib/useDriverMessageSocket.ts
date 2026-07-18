"use client";

import { useEffect, useRef, useState } from "react";
import { getToken } from "@/lib/api";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export type OperatorMessage = {
  type: "message";
  text: string;
  severity: "info" | "warn" | "critical";
};

export type WsStatus = "connecting" | "connected" | "reconnecting" | "disabled";

function wsUrl(token: string): string {
  const httpUrl = new URL(`${API_URL}/api/ws/driver`);
  httpUrl.protocol = httpUrl.protocol === "https:" ? "wss:" : "ws:";
  httpUrl.searchParams.set("token", token);
  return httpUrl.toString();
}

/**
 * Subscribe รับข้อความ/เสียงเตือนจาก operator แบบ real-time (REQ-3.3)
 * พร้อม auto-reconnect แบบ exponential backoff เหมือน control-center (REQ-4.4)
 */
export function useDriverMessageSocket(
  enabled: boolean,
  onMessage: (msg: OperatorMessage) => void,
) {
  const [status, setStatus] = useState<WsStatus>("connecting");
  const onMessageRef = useRef(onMessage);

  useEffect(() => {
    onMessageRef.current = onMessage;
  }, [onMessage]);

  const wsRef = useRef<WebSocket | null>(null);
  const retryCountRef = useRef(0);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closedByUsRef = useRef(false);

  useEffect(() => {
    if (!enabled) {
      setStatus("disabled");
      return;
    }
    closedByUsRef.current = false;

    function connect() {
      const token = getToken();
      if (!token) {
        setStatus("disabled");
        return;
      }

      setStatus(retryCountRef.current > 0 ? "reconnecting" : "connecting");
      const ws = new WebSocket(wsUrl(token));
      wsRef.current = ws;

      ws.onopen = () => {
        retryCountRef.current = 0;
        setStatus("connected");
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as OperatorMessage;
          if (msg.type === "message") onMessageRef.current(msg);
        } catch {
          // ข้อความที่ parse ไม่ได้ ไม่ควรทำให้ทั้ง connection พัง
        }
      };

      ws.onclose = () => {
        if (closedByUsRef.current) return;
        const delay = Math.min(1000 * 2 ** retryCountRef.current, 15000);
        retryCountRef.current += 1;
        setStatus("reconnecting");
        retryTimerRef.current = setTimeout(connect, delay);
      };

      ws.onerror = () => {
        ws.close();
      };
    }

    connect();

    return () => {
      closedByUsRef.current = true;
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
      wsRef.current?.close();
    };
  }, [enabled]);

  return { status };
}
