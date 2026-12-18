import { DomainEvent, EventBus, EventHandler } from "./event-bus";

export class InProcessEventBus implements EventBus {
	private readonly handlers = new Map<string, EventHandler<DomainEvent>[]>();

	async publish<E extends DomainEvent>(event: E): Promise<void> {
		const handlers = this.handlers.get(event.type) ?? [];

		for (const handler of handlers) {
			try {
				await handler(event);
			} catch (error) {
				console.error(`[events] Handler failed for ${event.type}:`, error);
			}
		}
	}

	subscribe<E extends DomainEvent>(type: E["type"], handler: EventHandler<E>): void {
		const handlers = this.handlers.get(type) ?? [];

		handlers.push(handler as EventHandler<DomainEvent>);
		this.handlers.set(type, handlers);
	}
}
