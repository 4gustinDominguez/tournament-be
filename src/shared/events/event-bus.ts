export interface DomainEvent {
	type: string;
	occurredAt: string;
}

export type EventHandler<E extends DomainEvent> = (event: E) => Promise<void>;

export interface EventBus {
	publish<E extends DomainEvent>(event: E): Promise<void>;
	subscribe<E extends DomainEvent>(type: E["type"], handler: EventHandler<E>): void;
}
