import type { PassengerArchetypeId, SeatZoneType } from '../types';

export interface GameEventMap {
  PASSENGER_BOARDED: {
    passengerId: string;
    archetype: PassengerArchetypeId;
    slotId: string | null;
    stopIndex: number;
  };
  PASSENGER_SEATED: {
    passengerId: string;
    slotId: string;
    zone: SeatZoneType;
  };
  PASSENGER_STANDING: {
    passengerId: string;
    slotId: string;
  };
  PASSENGER_REQUESTED_STOP: {
    passengerId: string;
    stopIndex: number;
    midRoute: boolean;
  };
  PASSENGER_EXITED: {
    passengerId: string;
    paid: boolean;
    stopIndex: number;
    midRoute: boolean;
  };
  FARE_RECEIVED: {
    passengerId: string;
    amount: number;
    trueFare: number;
    changeGiven: number;
    shortage: number;
  };
  DRIVER_DEPARTED: {
    fromStopIndex: number;
    nextStopIndex: number;
    driverName: string;
  };
  DRIVER_ARRIVED: {
    stopIndex: number;
    stopName: string;
    isMidRoute: boolean;
  };
  PLAYER_INTERACTED: {
    targetKind: 'passenger' | 'curb' | 'door' | 'driver' | 'aisle';
    targetId?: string;
    khalasiX: number;
  };
}

export type GameEventName = keyof GameEventMap;
export type GameEventListener<K extends GameEventName> = (
  payload: GameEventMap[K]
) => void;

type AnyListener = (payload: unknown) => void;

/**
 * Lightweight strongly-typed publish/subscribe event bus for decoupled
 * communication between simulation subsystems.
 *
 * Guarantees FIFO listener ordering and safe unsubscribe during emission.
 */
export class EventBus {
  private listeners = new Map<GameEventName, Set<AnyListener>>();

  public on<K extends GameEventName>(
    event: K,
    listener: GameEventListener<K>
  ): () => void {
    let bucket = this.listeners.get(event);
    if (!bucket) {
      bucket = new Set<AnyListener>();
      this.listeners.set(event, bucket);
    }
    bucket.add(listener as AnyListener);
    return () => {
      this.off(event, listener);
    };
  }

  public once<K extends GameEventName>(
    event: K,
    listener: GameEventListener<K>
  ): () => void {
    const wrapper: GameEventListener<K> = (payload) => {
      this.off(event, wrapper);
      listener(payload);
    };
    return this.on(event, wrapper);
  }

  public off<K extends GameEventName>(
    event: K,
    listener: GameEventListener<K>
  ): void {
    const bucket = this.listeners.get(event);
    if (!bucket) return;
    bucket.delete(listener as AnyListener);
    if (bucket.size === 0) {
      this.listeners.delete(event);
    }
  }

  public emit<K extends GameEventName>(
    event: K,
    payload: GameEventMap[K]
  ): void {
    const bucket = this.listeners.get(event);
    if (!bucket || bucket.size === 0) return;
    // Snapshot listener order so unsubscribing inside a callback is always safe.
    const snapshot = Array.from(bucket);
    for (const listener of snapshot) {
      if (bucket.has(listener)) {
        listener(payload);
      }
    }
  }

  public listenerCount(event?: GameEventName): number {
    if (event) {
      return this.listeners.get(event)?.size ?? 0;
    }
    let total = 0;
    for (const bucket of this.listeners.values()) {
      total += bucket.size;
    }
    return total;
  }

  public clear(event?: GameEventName): void {
    if (event) {
      this.listeners.delete(event);
      return;
    }
    this.listeners.clear();
  }
}
