import React from "react";
import { Events } from "matter-js";
import { describe, expect, it, vi } from 'vitest';
import { Engine, Physics } from "../components";
import { nextFrame } from '../test';
import { renderHook } from "@testing-library/react";
import { VariableProperty } from "../utils";
import { createCircleBody, createComposite, createConstraint, createPolygonBody, useCompositePhysics, usePolygonPhysics } from './usePhysics';
import { usePhysicsEngine } from "./usePhysicsEngine";
import { Position } from "../types";

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <Engine>
    <Physics>{children}</Physics>
  </Engine>
);

// Check each vertex is where it should be, allowing for rounding.
const expectVertices = (vertices: Matter.Vector[], expected: Position[]) => {
  expect(vertices).toHaveLength(expected.length);
  vertices.forEach(({ x, y }, i) => {
    expect(x).toBeCloseTo(expected[i][0]);
    expect(y).toBeCloseTo(expected[i][1]);
  });
};

// Render a hook inside the engine and physics, and run the engine until it unpauses.
const renderPhysicsHook = <T,>(hook: () => T) => {
  const result = renderHook(hook, { wrapper });
  nextFrame();
  return result;
};

// A 2 x 2 square, and an L made of two convex parts: a 1 x 2 upright and a 1 x 1 foot.
const SQUARE: Position[][] = [[[-1, -1], [1, -1], [1, 1], [-1, 1]]];
const L: Position[][] = [
  [[0, 0], [1, 0], [1, 2], [0, 2]],
  [[1, 1], [2, 1], [2, 2], [1, 2]],
];

describe('createPolygonBody', () => {
  it('creates a body from a single convex polygon, centred on its centre of mass', () => {
    const body = createPolygonBody([10, 20], SQUARE);
    expect(body.position.x).toBeCloseTo(10);
    expect(body.position.y).toBeCloseTo(20);
    expect(body.parts).toHaveLength(1);
    expectVertices(body.vertices, [[9, 19], [11, 19], [11, 21], [9, 21]]);
  });

  it('creates one body from several convex parts, keeping them where they were placed', () => {
    const body = createPolygonBody([0, 0], L);
    // matter-js keeps the whole body as the first part, then the parts it is made from.
    expect(body.parts).toHaveLength(3);
    expectVertices(body.parts[1].vertices, [[0, 0], [1, 0], [1, 2], [0, 2]]);
    expectVertices(body.parts[2].vertices, [[1, 1], [2, 1], [2, 2], [1, 2]]);
    // The centre of mass is weighted towards the larger upright.
    expect(body.position.x).toBeCloseTo((0.5 * 2 + 1.5 * 1) / 3);
    expect(body.position.y).toBeCloseTo((1 * 2 + 1.5 * 1) / 3);
  });

  it('applies body options to the whole body', () => {
    const body = createPolygonBody([0, 0], L, { friction: 0.9, label: 'block' });
    expect(body.friction).toBe(0.9);
    expect(body.label).toBe('block');
  });
});

describe('usePolygonPhysics', () => {
  it('moves the position property to the body\'s centre of mass', () => {
    const pos = new VariableProperty<Position>([0, 0]);
    renderPhysicsHook(() => usePolygonPhysics(pos, L, { isStatic: true }));
    expect(pos.current[0]).toBeCloseTo((0.5 * 2 + 1.5 * 1) / 3);
  });

  it('keeps the position and angle properties in sync with the body, both ways', () => {
    const pos = new VariableProperty<Position>([0, 0]);
    const angle = new VariableProperty(0);
    const { result } = renderPhysicsHook(() => usePolygonPhysics(pos, SQUARE, { isStatic: true }, angle));
    const body = result.current.current;

    pos.current = [50, 60];
    angle.current = Math.PI / 2;
    expect(body.position.x).toBeCloseTo(50);
    expect(body.position.y).toBeCloseTo(60);
    expect(body.angle).toBeCloseTo(Math.PI / 2);
  });

  it('falls under gravity once the engine runs', () => {
    const pos = new VariableProperty<Position>([0, 0]);
    renderPhysicsHook(() => usePolygonPhysics(pos, SQUARE));
    for (let i = 0; i < 5; i++) {
      nextFrame();
    }
    expect(pos.current[1]).toBeGreaterThan(0);
  });
});

describe('physics engine body controls', () => {
  it('moves, turns, spins and fixes a body in place', () => {
    const pos = new VariableProperty<Position>([0, 0]);
    const { result } = renderPhysicsHook(() => ({ body: usePolygonPhysics(pos, SQUARE, { isStatic: true }), engine: usePhysicsEngine() }));
    const { body, engine } = result.current;

    engine.setPosition(body.current, [5, 6]);
    expect(body.current.position.x).toBeCloseTo(5);
    expect(body.current.position.y).toBeCloseTo(6);

    engine.setAngle(body.current, 1);
    expect(body.current.angle).toBeCloseTo(1);

    engine.setAngularVelocity(body.current, 0.2);
    expect(body.current.angularVelocity).toBeCloseTo(0.2);

    engine.setStatic(body.current, true);
    expect(body.current.isStatic).toBe(true);
    engine.setStatic(body.current, false);
    expect(body.current.isStatic).toBe(false);
  });
});

// Two circles, 10 apart, joined by a spring.
const createPair = () => {
  const a = createCircleBody([0, 0], 2);
  const b = createCircleBody([10, 0], 2);
  return createComposite([a, b], [createConstraint(a, b, { stiffness: 0.5, damping: 0.1 })], { label: 'pair' });
};

describe('createCircleBody, createConstraint and createComposite', () => {
  it('creates a circle centred on the given position', () => {
    const body = createCircleBody([3, 4], 5, { label: 'ball' });
    expect(body.position.x).toBeCloseTo(3);
    expect(body.position.y).toBeCloseTo(4);
    expect(body.circleRadius).toBe(5);
    expect(body.label).toBe('ball');
  });

  it('joins two bodies, as long as the distance between them unless told otherwise', () => {
    const a = createCircleBody([0, 0], 1);
    const b = createCircleBody([3, 4], 1);
    const constraint = createConstraint(a, b, { stiffness: 0.2 });
    expect(constraint.bodyA).toBe(a);
    expect(constraint.bodyB).toBe(b);
    expect(constraint.length).toBeCloseTo(5);
    expect(constraint.stiffness).toBe(0.2);
  });

  it('groups bodies and constraints together', () => {
    const composite = createPair();
    expect(composite.bodies).toHaveLength(2);
    expect(composite.constraints).toHaveLength(1);
    expect(composite.label).toBe('pair');
  });
});

describe('useCompositePhysics', () => {
  it('adds the composite to the world, and removes it on unmount', () => {
    const { result, unmount } = renderPhysicsHook(() => ({ composite: useCompositePhysics(createPair), engine: usePhysicsEngine() }));
    const world = result.current.engine.engine.current?.world;
    expect(world?.composites).toContain(result.current.composite.current);

    unmount();
    expect(world?.composites).not.toContain(result.current.composite.current);
  });

  it('falls under gravity, calling the update function each frame', () => {
    const update = vi.fn();
    const { result } = renderPhysicsHook(() => useCompositePhysics(createPair, update));
    for (let i = 0; i < 5; i++) {
      nextFrame();
    }
    expect(update).toHaveBeenCalledWith(result.current.current);
    expect(result.current.current.bodies[0].position.y).toBeGreaterThan(0);
  });
});

describe('Physics fixedStep', () => {
  // Render the physics with the given fixed step, and count the steps and their lengths.
  const renderFixedStep = (fixedStep?: number) => {
    const fixedWrapper = ({ children }: { children: React.ReactNode }) => (
      <Engine>
        <Physics fixedStep={fixedStep}>{children}</Physics>
      </Engine>
    );
    const { result } = renderHook(usePhysicsEngine, { wrapper: fixedWrapper });
    nextFrame();

    const engine = result.current.engine.current;
    const deltas: number[] = [];
    if (engine) {
      Events.on(engine, 'beforeUpdate', () => deltas.push(engine.timing.lastDelta));
    }
    return deltas;
  };

  // The test setup moves time forwards by 15 ms each frame.
  it('moves forwards by each frame\'s time without a fixed step', () => {
    const deltas = renderFixedStep();
    nextFrame();
    nextFrame();
    expect(deltas).toHaveLength(2);
  });

  it('takes as many steps of exactly the fixed length as fit in each frame', () => {
    const deltas = renderFixedStep(5);
    nextFrame();
    nextFrame();
    expect(deltas).toHaveLength(6);
    expect(new Set(deltas)).toEqual(new Set([5]));
  });

  it('carries time left over from one frame into the next', () => {
    const deltas = renderFixedStep(10);
    nextFrame();
    nextFrame();
    nextFrame();
    nextFrame();
    // Each 15 ms frame holds one and a half steps; the half steps are kept and add up to more.
    expect(deltas).toHaveLength(6);
  });

  it('takes no more than ten steps in one frame', () => {
    const deltas = renderFixedStep(1);
    nextFrame();
    nextFrame();
    expect(deltas).toHaveLength(20);
  });
});
