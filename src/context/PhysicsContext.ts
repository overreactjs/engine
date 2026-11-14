import React from "react";
import { Engine } from "matter-js";
import { PhysicsCompositeUpdateFunction, PhysicsEvent, PhysicsEventType, PhysicsUpdateFunction, Position, Property, Velocity } from "../types";
import { VariableProperty } from "../utils";

type PhysicsContextProps = {
  engine: Property<Engine | null>;
  register: (body: Matter.Body, fn: PhysicsUpdateFunction) => () => void;
  registerComposite: (composite: Matter.Composite, fn: PhysicsCompositeUpdateFunction) => () => void;
  setGravity: (velocity: Velocity) => void;
  setVelocity: (body: Matter.Body, velocity: Velocity) => void;
  applyForce: (body: Matter.Body, position: Position, velocity: Velocity) => void;
  setPosition: (body: Matter.Body, position: Position) => void;
  setAngle: (body: Matter.Body, angle: number) => void;
  setAngularVelocity: (body: Matter.Body, velocity: number) => void;
  setStatic: (body: Matter.Body, isStatic: boolean) => void;
  addEventListener: (type: PhysicsEventType, fn: (event: PhysicsEvent) => void) => void;
  removeEventListener: (type: PhysicsEventType, fn: (event: PhysicsEvent) => void) => void;
}

export const PhysicsContext = React.createContext<PhysicsContextProps>({
  engine: new VariableProperty(null),
  register: () => () => {},
  registerComposite: () => () => {},
  setGravity: () => {},
  setVelocity: () => {},
  applyForce: () => {},
  setPosition: () => {},
  setAngle: () => {},
  setAngularVelocity: () => {},
  setStatic: () => {},
  addEventListener: () => {},
  removeEventListener: () => {},
});
