/**
 * Socket.IO event contract. Event names and rooms come from backend src/sockets.
 * Payloads are intentionally loose until each feature module pins its own shape
 * (orders: Module 4/5, deliveries: Module 6).
 */
export type EventPayload = Record<string, unknown>;

export interface ServerToClientEvents {
  'order:new': (payload: EventPayload) => void;
  'order:status': (payload: EventPayload) => void;
  'delivery:available': (payload: EventPayload) => void;
  'delivery:status': (payload: EventPayload) => void;
  'rider:location': (payload: EventPayload) => void;
}

export interface ClientToServerEvents {
  'rider:location': (payload: { customerId: string; lat: number; lng: number }) => void;
}
