"use client";

import { useEffect, useRef, useState } from "react";
import { getToken } from "@/lib/api";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export type DriverEventMessage = {
  type: "event";
  event_id: string;
  trip_id: string;
  driver_id: string;
  driver_name: string | null;
  severity: string;
  ear_value: number | null;
  mar_value: number | null;
  head_pose_value: number | null;
  created_at: string;
};

export type WsStatus = "connecting" | "connected" | "reconnecting" | "disabled";

function wsUrl(token: string): string {
  // แปลง http(s) เป็น ws(s) ให้ตรงกับ scheme ของ backend จริง (REQ-4.2)
  const httpUrl = new URL(`${API_URL}/api/ws/control-center`);
  httpUrl.protocol = httpUrl.protocol === "https:" ? "wss:" : "ws:";
  httpUrl.searchParams.set("token", token);
  return httpUrl.toString();
}

/**
 * Subscribe รับ event แบบ real-time จาก control-center WebSocket (REQ-4.2)
 * พร้อม auto-reconnect แบบ exponential backoff เมื่อหลุดการเชื่อมต่อ (REQ-4.4)
 */
export function useControlCenterSocket(
  onEvent: (msg: DriverEventMessage) => void,
) {
  const [status, setStatus] = useState<WsStatus>("connecting");
  const onEventRef = useRef(onEvent);

  // อัปเดต callback ล่าสุดใน effect (ห้ามแตะ ref ระหว่าง render)
  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  const wsRef = useRef<WebSocket | null>(null);
  const retryCountRef = useRef(0);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closedByUsRef = useRef(false);

  useEffect(() => {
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
          const msg = JSON.parse(event.data) as DriverEventMessage;
          if (msg.type === "event") onEventRef.current(msg);
        } catch {
          // ข้อความที่ parse ไม่ได้ ไม่ควรทำให้ทั้ง connection พัง
        }
      };

      ws.onclose = () => {
        if (closedByUsRef.current) return;
        // Reconnect แบบ exponential backoff (1s, 2s, 4s, ... สูงสุด 15s)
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
  }, []);

  return { status };
}
