import { EventBus } from "./event-bus";
import { InProcessEventBus } from "./in-process-event-bus";

export const appEventBus: EventBus = new InProcessEventBus();
