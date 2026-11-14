import { MutableRefObject, useCallback, useContext, useEffect, useRef, useState } from "react";
import { Bodies, Body, Composite, Constraint, Vertices } from "matter-js";
import { PhysicsContext } from "../context";
import { Property, PhysicsCompositeUpdateFunction, PhysicsUpdateFunction, Position, Size } from "../types";
import { VariableProperty } from "../utils";
import { usePropertyListen } from "./usePropertyListen";

/**
 * Register a new physics body.
 */
export const usePhysicsBody = (
  body: MutableRefObject<Matter.Body>,
  update: PhysicsUpdateFunction,
) => {
  const { register } = useContext(PhysicsContext);

  useEffect(
    () => register(body.current, update),
    [body, register, update],
  );
};

/**
 * Register a new box shaped physics body.
 */
export const useBoxPhysics = (
  pos: Property<Position>,
  size: Property<Size>,
  options?: Matter.IBodyDefinition,
): MutableRefObject<Body> => {
  const [x, y] = pos.current;
  const [w, h] = size.current;

  const body = useRef(Bodies.rectangle(x, y, w, h, options));
  const update = useSyncPositions(body, pos);

  usePhysicsBody(body, update);

  return body;
};

/**
 * Register a new circular physics body.
 */
export const useCirclePhysics = (
  pos: Property<Position>,
  radius: Property<number>,
  options?: Matter.IBodyDefinition,
): MutableRefObject<Body> => {
  const [x, y] = pos.current;
  const r = radius.current;

  const body = useRef(Bodies.circle(x, y, r, options));
  const update = useSyncPositions(body, pos);

  usePhysicsBody(body, update);

  return body;
};

/**
 * Create a physics body from one or more convex polygons. Each part is a list of points, relative to
 * the given position, going round the polygon. Shapes that are not convex, such as an L, must be
 * made from several convex parts, as matter-js cannot split them up without an extra library.
 *
 * The body's position is its centre of mass, which is not always the given position.
 */
export const createPolygonBody = (
  [x, y]: Position,
  parts: Position[][],
  options?: Matter.IBodyDefinition,
): Body => {
  const shapes = parts.map((points) => {
    const vertices = points.map(([px, py]) => ({ x: x + px, y: y + py }));
    return { position: Vertices.centre(vertices), vertices };
  });

  if (shapes.length === 1) {
    return Body.create({ ...options, ...shapes[0] });
  }

  return Body.create({ ...options, parts: shapes.map((shape) => Body.create(shape)) });
};

/**
 * Register a new physics body, made from one or more convex polygons. See `createPolygonBody` for
 * how the parts are described.
 *
 * The body is positioned by its centre of mass, so the position property is moved there when the
 * body is created, and keeps following it. To draw the body, use the vertices of its parts (or of
 * the body itself, if it has one part), which matter-js keeps up to date as it moves and turns.
 *
 * If an angle property is given, it is kept in sync with the body's angle in the same way as the
 * position: changing it turns the body, and the body turning changes it.
 */
export const usePolygonPhysics = (
  pos: Property<Position>,
  parts: Position[][],
  options?: Matter.IBodyDefinition,
  angle?: Property<number>,
): MutableRefObject<Body> => {
  const [initial] = useState(() => {
    const created = createPolygonBody(pos.current, parts, options);
    pos.current = [created.position.x, created.position.y];
    return created;
  });

  const body = useRef(initial);
  const syncPosition = useSyncPositions(body, pos);
  const syncAngle = useSyncAngle(body, angle);

  const update = useCallback((current: Body) => {
    syncPosition(current);
    syncAngle(current);
  }, [syncPosition, syncAngle]);

  usePhysicsBody(body, update);

  return body;
};

/**
 * Create a circular physics body, centred on the given position, without registering it. Use it to
 * build up a composite, such as a soft body.
 */
export const createCircleBody = (
  [x, y]: Position,
  radius: number,
  options?: Matter.IBodyDefinition,
): Body => {
  return Bodies.circle(x, y, radius, options);
};

/**
 * Create a constraint joining two bodies. By default it is a rigid rod as long as the distance
 * between them; give it a `stiffness` below 1 and some `damping` to make it a spring.
 */
export const createConstraint = (
  bodyA: Body,
  bodyB: Body,
  options?: Omit<Matter.IConstraintDefinition, 'bodyA' | 'bodyB'>,
): Constraint => {
  return Constraint.create({ ...options, bodyA, bodyB });
};

/**
 * Create a composite, a group of bodies and constraints that are added to, and removed from, the
 * physics engine together. Register it with `useCompositePhysics`.
 */
export const createComposite = (
  bodies: Body[],
  constraints: Constraint[],
  options?: Matter.ICompositeDefinition,
): Composite => {
  const composite = Composite.create(options);
  Composite.add(composite, [...bodies, ...constraints]);
  return composite;
};

/**
 * Register a composite, made by `create` when the component mounts, and removed when it unmounts.
 * The update function, if given, is called once each frame after the physics has moved, so that
 * the positions of the composite's bodies can be synced with other elements.
 */
export const useCompositePhysics = (
  create: () => Composite,
  update?: PhysicsCompositeUpdateFunction,
): MutableRefObject<Composite> => {
  const { registerComposite } = useContext(PhysicsContext);
  const [initial] = useState(create);
  const composite = useRef(initial);

  // Always call the latest update function, without registering the composite again.
  const latest = useRef(update);
  latest.current = update;

  useEffect(
    () => registerComposite(composite.current, (current) => latest.current?.(current)),
    [composite, registerComposite],
  );

  return composite;
};

/**
 * Keep the given angle property, if there is one, in sync with the angle of the physics body, in
 * the same way as `useSyncPositions` does for position.
 */
export const useSyncAngle = (body: MutableRefObject<Body>, angle?: Property<number>) => {
  // Hooks cannot be called conditionally, so without an angle property, listen to one that never
  // changes.
  const [unused] = useState(() => new VariableProperty(0));

  // Update the angle of the physics body in the physics engine.
  const updateBody = useCallback((value: number) => {
    if (angle && value !== body.current.angle) {
      Body.setAngle(body.current, value);
    }
  }, [angle, body]);

  // Listen for changes made to the angle, then reflect those changes in the physics engine.
  usePropertyListen(angle ?? unused, updateBody);

  // Return a callback that is called by the physics engine to synchronise the angle property.
  return useCallback(({ angle: current }: Matter.Body) => {
    if (angle && current !== angle.current) {
      angle.current = current;
    }
  }, [angle]);
};

/**
 * Keep the given position property in sync with the position of the physics body.
 * To do this we have to keep track of the last position, so that if it is manually changed, the
 * physics body changes to match, otherwise, the physics body position take priority.
 */
export const useSyncPositions = (body: MutableRefObject<Body>, pos: Property<Position>) => {
  // Update the position of the physics body in the physics engine.
  const updateBody = useCallback(([x, y]: Position) => {
    if (x !== body.current.position.x || y !== body.current.position.y) {
      Body.setPosition(body.current, { x, y });
    }
  }, [body]);

  // Listen for changes made to the position, then reflect those changes in the physics engine.
  usePropertyListen(pos, updateBody);

  // Return a callback that is called by the physics engine to synchronise the position property.
  return useCallback(({ position: { x, y } }: Matter.Body) => {
    if (x !== pos.current[0] || y !== pos.current[1]) {
      pos.current = [x, y];
    }
  }, [pos]);
};
