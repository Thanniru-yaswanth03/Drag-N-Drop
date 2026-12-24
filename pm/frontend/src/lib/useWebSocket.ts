"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { isGuestMode } from "@/lib/api";

type UseWebSocketOptions = {
  projectId: string | null;
  username: string | null;
  onMessage?: (data: unknown) => void;
};

export function useWebSocket({ projectId, username, onMessage }: UseWebSocketOptions) {
  const [isConnected, setIsConnected] = useState(false);
  const [status, setStatus] = useState<"connected" | "connecting" | "disconnected">("disconnected");
  const wsRef = useRef<WebSocket | null>(null);
  const onMessageRef = useRef(onMessage);

  useEffect(() => {
    onMessageRef.current = onMessage;
  }, [onMessage]);

  useEffect(() => {
    if (!projectId || !username || isGuestMode()) {
      queueMicrotask(() => {
        setIsConnected(false);
        setStatus("disconnected");
      });
      return;
    }

    const token = typeof localStorage !== "undefined" ? localStorage.getItem("pm_auth_token") : null;
    if (!token) {
      queueMicrotask(() => {
        setIsConnected(false);
        setStatus("disconnected");
      });
      return;
    }

    const envUrl = process.env.NEXT_PUBLIC_API_URL;
    let wsHost = typeof window !== "undefined" ? window.location.host : "";
    let wsProtocol = typeof window !== "undefined" && window.location.protocol === "https:" ? "wss:" : "ws:";

    if (envUrl) {
      const cleanEnv = envUrl.replace(/\/$/, "");
      if (cleanEnv.startsWith("https://")) {
        wsProtocol = "wss:";
        wsHost = cleanEnv.replace("https://", "");
      } else if (cleanEnv.startsWith("http://")) {
        wsProtocol = "ws:";
        wsHost = cleanEnv.replace("http://", "");
      }
    } else if (typeof window !== "undefined") {
      if ((window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1") && window.location.protocol === "http:") {
        wsHost = "127.0.0.1:8000";
        wsProtocol = "ws:";
      } else if (window.location.port !== "8000" && window.location.port !== "8001") {
        wsHost = "drag-n-drop-28p3.onrender.com";
        wsProtocol = "wss:";
      }
    }

    const url = `${wsProtocol}//${wsHost}/ws/projects/${encodeURIComponent(projectId)}?token=${encodeURIComponent(token)}`;
    let disposed = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let attempts = 0;

    const connect = () => {
      if (disposed) return;
      try {
        setStatus("connecting");
        const ws = new WebSocket(url);
        wsRef.current = ws;

        ws.onopen = () => {
          if (disposed) {
            ws.close();
            return;
          }
          attempts = 0;
          setIsConnected(true);
          setStatus("connected");
        };

        ws.onmessage = (event) => {
          try {
            const payload = JSON.parse(event.data);
            if (onMessageRef.current) onMessageRef.current(payload);
          } catch {
            // Ignore invalid JSON
          }
        };

        ws.onclose = (event) => {
          if (disposed) return;
          setIsConnected(false);
          setStatus("disconnected");
          // Stop reconnecting on auth/permission rejection (4001/4003) or after 5 attempts
          if (event.code === 4001 || event.code === 4003 || attempts >= 5) return;
          const delay = Math.min(30000, 1500 * Math.pow(2, attempts));
          attempts += 1;
          reconnectTimer = setTimeout(connect, delay);
        };

        ws.onerror = () => {
          if (!disposed) {
            setIsConnected(false);
            setStatus("disconnected");
          }
        };
      } catch {
        setIsConnected(false);
        setStatus("disconnected");
      }
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [projectId, username]);

  const send = useCallback((data: unknown) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(data));
    }
  }, []);

  return { isConnected, status, send };
}

