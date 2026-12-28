import { MutableRefObject, useContext, useLayoutEffect } from "react";
import { SpriteSetContext } from "../components";
import { Property } from "../types";

export const useSpriteSet = (name: string | undefined, element: MutableRefObject<HTMLOrSVGElement | null>, reset: () => void, visible?: Property<boolean>) => {
  const { register } = useContext(SpriteSetContext);
  
  useLayoutEffect(() => {
    if (name) {
      return register(name, element, reset, visible);
    }
  }, [element, name, register, reset, visible]);
};
