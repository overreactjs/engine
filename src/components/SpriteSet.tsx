import React, { useRef, useCallback, useMemo, MutableRefObject } from "react";
import { useProperty, useRender } from "../hooks";
import { Prop, Property } from "../types";

type AnimationConfig = {
  element: MutableRefObject<HTMLOrSVGElement | null>;
  reset: () => void;
  visible?: Property<boolean>;
}

type SpriteSetProps = {
  animation: Prop<string>;
  children: React.ReactNode;
};

/**
 * SpriteSet
 * ---------
 * 
 * Wrap a set of bitmap or vector sprites, ensuring that only one is ever shown at once, based on
 * the current animation. A sprite that isn't visible stays hidden, even when it's the current one.
 */
export const SpriteSet: React.FC<SpriteSetProps> = (props) => {
  const animation = useProperty(props.animation);
  const animations = useRef<Map<string, AnimationConfig>>(new Map());
  const previous = useRef<string | null>(null);
  
  const register = useCallback((name: string, element: MutableRefObject<HTMLOrSVGElement | null>, reset: () => void, visible?: Property<boolean>) => {
    animations.current.set(name, { element, reset, visible });
    return () => animations.current.delete(name);
  }, []);

  const context = useMemo(() => ({ register }), [register]);

  // Sprites also show and hide themselves when their visibility changes, without knowing which one is
  // current. They render before the sprite set does, so whatever is decided here is what's shown.
  useRender(() => {
    const configs = [...animations.current.values()];

    if (animation.invalidated || configs.some(({ visible }) => visible?.invalidated)) {
      for (const [id, { element, reset, visible }] of animations.current) {
        const elem = element.current as HTMLElement;
        const isCurrent = id === animation.current;

        if (isCurrent && id !== previous.current) {
          reset();
        }

        elem.style.display = isCurrent && visible?.current !== false ? 'block' : 'none';
      }

      previous.current = animation.current;
      animation.invalidated = false;
    }
  });
  
  return (
    <SpriteSetContext.Provider value={context}>
      {props.children}
    </SpriteSetContext.Provider>
  );
};

type SpriteSetContextProps = {
  register: (animation: string, element: MutableRefObject<HTMLOrSVGElement | null>, reset: () => void, visible?: Property<boolean>) => () => void;
}

export const SpriteSetContext = React.createContext<SpriteSetContextProps>({
  register: () => () => {},
});
