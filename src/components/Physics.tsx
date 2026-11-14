import React, { useCallback, useEffect, useMemo, useRef } from "react";
import { Engine, Composite, Events, Body } from "matter-js";
import { PhysicsContext } from "../context";
import { useEventListeners, useProperty, useUpdate } from "../hooks";
import { PhysicsCompositeUpdateFunction, PhysicsEvent, PhysicsEventType, PhysicsUpdateFunction, Position, Velocity } from "../types";

// The most fixed steps taken in one frame, so a slow frame cannot snowball into slower ones.
const MAX_FIXED_STEPS = 10;

type PhysicsProps = {
  children: React.ReactNode;
  fixedStep?: number;
}

/**
 * Physics
 * -------
 *
 * Setup the physics engine (using matter-js), and provide functions for registering new physical
 * bodies via context.
 *
 * By default, the physics moves forwards by each frame's time. If `fixedStep` (ms) is given, it
 * instead moves forwards in steps of exactly that length, as many as fit in the time that has
 * passed. Springs (constraints) are much more stable with steps of the same length.
 */
export const Physics: React.FC<PhysicsProps> = ({ children, fixedStep }) => {
  const engine = useProperty(Engine.create());
  const updaters = useRef<Map<Matter.Body, PhysicsUpdateFunction>>(new Map());
  const compositeUpdaters = useRef<Map<Matter.Composite, PhysicsCompositeUpdateFunction>>(new Map());
  const unstepped = useRef(0);
  
  /**
   * Register function is used to add (and remove) physics bodies to (and from) the system. Each
   * body is paired with an update function, which is called each time the body moves, allowing
   * its properties (such as position and rotation) to be synced with other elements.
   */
  const register = useCallback((body: Matter.Body, fn: PhysicsUpdateFunction) => {
    Composite.add(engine.current.world, body);
    updaters.current.set(body, fn);

    return () => {
      Composite.remove(engine.current.world, body)
      updaters.current.delete(body);
    };
  }, [engine]);

  /**
   * Register a composite, a group of bodies and constraints that are added and removed together,
   * such as a soft body made from bodies joined by springs. Its update function is called once
   * each frame, after the physics has moved.
   */
  const registerComposite = useCallback((composite: Matter.Composite, fn: PhysicsCompositeUpdateFunction) => {
    Composite.add(engine.current.world, composite);
    compositeUpdaters.current.set(composite, fn);

    return () => {
      Composite.remove(engine.current.world, composite);
      compositeUpdaters.current.delete(composite);
    };
  }, [engine]);

  /**
   * Set the angle of gravity.
   */
  const setGravity = useCallback(([x, y]: Velocity) => {
    engine.current.gravity.x = x;
    engine.current.gravity.y = y;
  }, [engine]);

  /**
   * Set the velocity of a physics body.
   */
  const setVelocity = useCallback((body: Matter.Body, [x, y]: Velocity) => {
    Body.setVelocity(body, { x, y });
  }, []);

  /**
   * Apply a force to a physics body.
   */
  const applyForce = useCallback((body: Matter.Body, [px, py]: Position, [vx, vy]: Velocity) => {
    Body.applyForce(body, { x: px, y: py }, { x: vx, y: vy });
  }, []);

  /**
   * Move a physics body to a position, such as when it is being dragged.
   */
  const setPosition = useCallback((body: Matter.Body, [x, y]: Position) => {
    Body.setPosition(body, { x, y });
  }, []);

  /**
   * Turn a physics body to an angle, in radians.
   */
  const setAngle = useCallback((body: Matter.Body, angle: number) => {
    Body.setAngle(body, angle);
  }, []);

  /**
   * Set how fast a physics body is spinning, in radians per step.
   */
  const setAngularVelocity = useCallback((body: Matter.Body, velocity: number) => {
    Body.setAngularVelocity(body, velocity);
  }, []);

  /**
   * Make a physics body static, so that it stays where it is put, or dynamic again, so that it moves
   * under gravity and collisions.
   */
  const setStatic = useCallback((body: Matter.Body, isStatic: boolean) => {
    Body.setStatic(body, isStatic);
  }, []);

  /**
   * 
   */
  const { addEventListener, removeEventListener, fireEvent } = useEventListeners<PhysicsEventType, PhysicsEvent>();
  const handleCollision = useCallback((event: Matter.IEventCollision<Engine>) => {
    fireEvent('collision', event);
  }, [fireEvent]);

  /**
   * 
   */
  useEffect(() => {
    const e = engine.current;
    Events.on(e, 'collisionStart', handleCollision);
    return () => Events.off(e, 'collisionStart', handleCollision);
  }, [engine, handleCollision]);

  /**
   * Each frame, play the physics system forwards, then call all of the update functions.
   */
  useUpdate((delta) => {
    if (fixedStep) {
      unstepped.current += delta;

      let steps = 0;
      while (unstepped.current >= fixedStep && steps < MAX_FIXED_STEPS) {
        Engine.update(engine.current, fixedStep);
        unstepped.current -= fixedStep;
        steps++;
      }

      // Drop any time that could not be caught up on, rather than carrying it into the next frame.
      unstepped.current = Math.min(unstepped.current, fixedStep);
    } else {
      Engine.update(engine.current, delta);
    }

    for (const [body, update] of updaters.current) {
      update(body);
    }

    for (const [composite, update] of compositeUpdaters.current) {
      update(composite);
    }
  });

  const context = useMemo(() => ({
    engine, register, registerComposite, setGravity, setVelocity, applyForce, setPosition, setAngle, setAngularVelocity, setStatic, addEventListener, removeEventListener
  }), [engine, register, registerComposite, setGravity, setVelocity, applyForce, setPosition, setAngle, setAngularVelocity, setStatic, addEventListener, removeEventListener]);

  return (
    <PhysicsContext.Provider value={context}>
      {children}
    </PhysicsContext.Provider>
  );
};
