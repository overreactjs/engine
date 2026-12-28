import { describe, expect, it } from 'vitest';
import { advanceFrames, nextFrame, render } from '../test';
import { BitmapSpriteAsset, Prop } from '../types';
import { VariableProperty } from '../utils';
import { BitmapSprite } from './BitmapSprite';
import { Node } from './Node';
import { SpriteSet } from './SpriteSet';

const createSprite = (url: string): BitmapSpriteAsset => ({ url, size: [96, 64], count: 3, rate: 20 });

const IDLE = createSprite('idle.png');
const RUN = createSprite('run.png');

describe('SpriteSet', () => {
  const renderSubject = (animation: Prop<string>, visible?: Prop<boolean>) => {
    return render(
      <SpriteSet animation={animation}>
        <BitmapSprite name="idle" sprite={IDLE} size={[32, 64]} visible={visible} />
        <BitmapSprite name="run" sprite={RUN} size={[32, 64]} visible={visible} />
      </SpriteSet>
    );
  };

  const getSprite = (name: string) => {
    const sprites = [...document.body.getElementsByTagName('div')];
    return sprites.find((elem) => elem.style.backgroundImage.includes(name))!;
  };

  const getShown = () => ['idle', 'run'].filter((name) => getSprite(name).style.display !== 'none');

  it('only shows the sprite for the current animation', () => {
    const animation = new VariableProperty('idle');
    renderSubject(animation);
    expect(getShown()).toEqual(['idle']);

    animation.current = 'run';
    nextFrame();
    expect(getShown()).toEqual(['run']);
  });

  it('shows nothing when the sprites are not visible', () => {
    renderSubject('idle', false);
    expect(getShown()).toEqual([]);
  });

  it('shows nothing when the parent node is not visible', () => {
    render(
      <Node visible={false}>
        <SpriteSet animation="idle">
          <BitmapSprite name="idle" sprite={IDLE} size={[32, 64]} />
          <BitmapSprite name="run" sprite={RUN} size={[32, 64]} />
        </SpriteSet>
      </Node>
    );
    expect(getShown()).toEqual([]);
  });

  it('only shows the current sprite again when the sprites become visible', () => {
    const visible = new VariableProperty(true);
    renderSubject('idle', visible);

    visible.current = false;
    nextFrame();
    expect(getShown()).toEqual([]);

    visible.current = true;
    nextFrame();
    expect(getShown()).toEqual(['idle']);
  });

  it('stays hidden when the animation changes while the sprites are not visible', () => {
    const animation = new VariableProperty('idle');
    const visible = new VariableProperty(false);
    renderSubject(animation, visible);

    animation.current = 'run';
    nextFrame();
    expect(getShown()).toEqual([]);

    visible.current = true;
    nextFrame();
    expect(getShown()).toEqual(['run']);
  });

  it('does not restart the animation when the sprites are hidden and shown again', () => {
    const visible = new VariableProperty(true);
    renderSubject('idle', visible);
    advanceFrames(4); // 15 x 4 = 60
    expect(getSprite('idle')).toHaveStyle({ 'background-position': '-32px 0px' });

    visible.current = false;
    nextFrame();
    visible.current = true;
    nextFrame();
    expect(getSprite('idle')).toHaveStyle({ 'background-position': '-32px 0px' });
  });
});
