"use client";

import { useEffect, useRef, useState } from "react";
import { getToken } from "@/lib/api";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export type RuleModelStatus = "none" | "loading" | "ready" | "error";

/**
 * Custom IOHandler ให้ tf.loadLayersModel โหลด model.json/weights.bin ผ่าน endpoint
 * ที่ต้องแนบ JWT header ได้ (`tf.loadLayersModel(url)` แบบ string ธรรมดาไม่รองรับ
 * custom header ใน browser fetch)
 */
function createAuthIOHandler(token: string) {
  return {
    load: async () => {
      const headers = { Authorization: `Bearer ${token}` };
      const modelJsonRes = await fetch(`${API_URL}/api/rule-models/active/model.json`, {
        headers,
      });
      if (!modelJsonRes.ok) {
        // 404 = ไม่มีโมเดล active (สถานะปกติ ไม่ต้อง retry) แยกจาก error ชั่วคราวอื่นๆ
        const err = new Error(`โหลด model.json ไม่สำเร็จ (${modelJsonRes.status})`);
        (err as Error & { status?: number }).status = modelJsonRes.status;
        throw err;
      }
      const modelJson = await modelJsonRes.json();

      const weightsRes = await fetch(`${API_URL}/api/rule-models/active/weights.bin`, {
        headers,
      });
      if (!weightsRes.ok) {
        throw new Error(`โหลด weights ไม่สำเร็จ (${weightsRes.status})`);
      }
      const weightData = await weightsRes.arrayBuffer();

      return {
        modelTopology: modelJson.modelTopology,
        weightSpecs: modelJson.weightsManifest[0].weights,
        weightData,
        format: modelJson.format,
        generatedBy: modelJson.generatedBy,
        convertedBy: modelJson.convertedBy,
      };
    },
  };
}

/**
 * โหลด rule model เสริมจาก Teachable Machine (TFJS) ที่ admin เปิดใช้งานอยู่ (REQ-2.5)
 * รันคู่กับ MediaPipe EAR/MAR ไม่ใช่แทนที่ — ถ้าไม่มีโมเดล active หรือโหลดไม่สำเร็จ
 * ให้ fallback เหลือแค่ EAR/MAR โดยไม่ error ทั้งแอป (ตาม negative case ของ REQ-2.5/6.3)
 */
export function useRuleModel(enabled: boolean) {
  const [status, setStatus] = useState<RuleModelStatus>("none");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const modelRef = useRef<any>(null);

  useEffect(() => {
    if (!enabled) {
      setStatus("none");
      return;
    }
    let cancelled = false;

    async function load(attempt = 0) {
      const token = getToken();
      if (!token) {
        setStatus("none");
        return;
      }
      setStatus("loading");
      try {
        const tf = await import("@tensorflow/tfjs");
        const model = await tf.loadLayersModel(createAuthIOHandler(token) as never);
        if (cancelled) {
          model.dispose();
          return;
        }
        modelRef.current = model;
        setStatus("ready");
      } catch (err) {
        if (cancelled) return;
        const status = (err as Error & { status?: number }).status;
        // 404 = ไม่มีโมเดล active (สถานะปกติ) ไม่ต้อง retry - fallback เงียบๆ เหลือ EAR/MAR
        // error ชั่วคราวอื่น (เน็ตหลุด) retry ได้สูงสุด 3 ครั้ง (2s/4s/8s) เพราะ effect รัน
        // แค่ตอน mount จะไม่ลองใหม่เองถ้าไม่ retry ตรงนี้ ฟีเจอร์เสริมจะดับทั้ง session
        if (status !== 404 && attempt < 3) {
          const delay = 2000 * 2 ** attempt;
          setTimeout(() => {
            if (!cancelled) void load(attempt + 1);
          }, delay);
          return;
        }
        setStatus("error");
      }
    }

    void load();
    return () => {
      cancelled = true;
      modelRef.current?.dispose?.();
      modelRef.current = null;
    };
  }, [enabled]);

  /** ทำนายจาก EAR/MAR ปัจจุบัน คืนค่า 0-1 (ความน่าจะเป็นที่ตรงกับ label ที่ index 0) หรือ null ถ้าโมเดลยังไม่พร้อม */
  async function predict(ear: number, mar: number): Promise<number | null> {
    const model = modelRef.current;
    if (!model || status !== "ready") return null;
    try {
      const tf = await import("@tensorflow/tfjs");
      const input = tf.tensor2d([[ear, mar]]);
      const output = model.predict(input) as InstanceType<typeof tf.Tensor>;
      const data = await output.data();
      input.dispose();
      output.dispose();
      return data[0] ?? null;
    } catch {
      return null;
    }
  }

  return { status, predict };
}
