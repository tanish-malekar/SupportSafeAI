"use client";
// Rigged avatar with morph-target expressions and mouth shapes, adapted from the standalone
// avatar prototype in ai-avatar/ai-avatar-frontend.
import { Canvas, useFrame } from '@react-three/fiber';
import { useAnimations, useGLTF, useProgress } from '@react-three/drei';
import { Component, Suspense, useEffect, useMemo, useRef, useState, type MutableRefObject, type ReactNode } from 'react';
import { MathUtils, type Group, type Object3D, type SkinnedMesh } from 'three';

const MODEL = '/models/companion.glb';
const ANIMATIONS = '/models/animations.glb';

const EXPRESSIONS: Record<string, Record<string, number>> = {
  calm: { mouthSmileLeft: 0.18, mouthSmileRight: 0.18 },
  supportive: {
    browInnerUp: 0.17, eyeSquintLeft: 0.25, eyeSquintRight: 0.25,
    mouthSmileLeft: 0.35, mouthSmileRight: 0.35,
  },
  concerned: {
    browInnerUp: 0.55, mouthFrownLeft: 0.3, mouthFrownRight: 0.3,
    eyeSquintLeft: 0.2, eyeSquintRight: 0.2,
  },
};
const EXPRESSION_KEYS = Array.from(new Set(Object.values(EXPRESSIONS).flatMap(Object.keys)));
// Vowel shapes cycled while speaking; the audio level decides how far the mouth opens.
const VISEMES = ['viseme_aa', 'viseme_E', 'viseme_O', 'viseme_I', 'viseme_U'];

type Props = { level: MutableRefObject<number>; expression: string; speaking: boolean };

function Model({ level, expression, speaking }: Props) {
  const group = useRef<Group>(null);
  const { scene } = useGLTF(MODEL);
  const { animations } = useGLTF(ANIMATIONS);
  const { actions } = useAnimations(animations, group);
  const [talk, setTalk] = useState('Talking_1');
  const blink = useRef(false);

  const faces = useMemo(() => {
    const found: SkinnedMesh[] = [];
    scene.traverse((child: Object3D) => {
      const mesh = child as SkinnedMesh;
      if (mesh.isSkinnedMesh) mesh.frustumCulled = false;
      if (mesh.morphTargetDictionary) found.push(mesh);
    });
    return found;
  }, [scene]);

  useEffect(() => {
    if (speaking) setTalk(`Talking_${MathUtils.randInt(0, 2)}`);
  }, [speaking]);

  useEffect(() => {
    const action = actions[speaking ? talk : 'Idle'];
    action?.reset().fadeIn(0.4).play();
    return () => { action?.fadeOut(0.4); };
  }, [actions, speaking, talk]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const next = () => {
      timer = setTimeout(() => {
        blink.current = true;
        timer = setTimeout(() => { blink.current = false; next(); }, 160);
      }, MathUtils.randInt(1500, 4500));
    };
    next();
    return () => clearTimeout(timer);
  }, []);

  useFrame(({ clock }) => {
    const open = Math.min(1, level.current);
    const viseme = VISEMES[Math.floor(clock.elapsedTime * 9) % VISEMES.length];
    const face = EXPRESSIONS[expression] ?? EXPRESSIONS.calm;
    for (const mesh of faces) {
      const set = (name: string, value: number, speed: number) => {
        const index = mesh.morphTargetDictionary?.[name];
        if (index === undefined || !mesh.morphTargetInfluences) return;
        mesh.morphTargetInfluences[index] = MathUtils.lerp(mesh.morphTargetInfluences[index], value, speed);
      };
      EXPRESSION_KEYS.forEach((key) => set(key, face[key] ?? 0, 0.1));
      set('eyeBlinkLeft', blink.current ? 1 : 0, 0.5);
      set('eyeBlinkRight', blink.current ? 1 : 0, 0.5);
      set('jawOpen', open * 0.45, 0.5);
      VISEMES.forEach((name) => set(name, name === viseme ? open * 0.8 : 0, 0.35));
    }
  });

  return <group ref={group}><primitive object={scene} /></group>;
}

function Loading() {
  const { active, progress } = useProgress();
  if (!active) return null;
  return <p className="absolute inset-0 grid place-items-center text-sm text-teal-900">Loading companion… {Math.round(progress)}%</p>;
}

// Without WebGL or the model file the conversation still has to work.
class Fallback extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    return this.state.failed
      ? <p className="grid h-full place-items-center px-6 text-center text-sm text-teal-900">The 3D companion cannot be shown on this device. You can keep talking below.</p>
      : this.props.children;
  }
}

export default function SupportAvatar(props: Props) {
  // Some mobile viewports report the container size late; a resize event makes the canvas measure again.
  useEffect(() => {
    const timers = [100, 600, 2000].map((ms) => setTimeout(() => window.dispatchEvent(new Event('resize')), ms));
    return () => timers.forEach(clearTimeout);
  }, []);
  return (
    <div className="relative h-72 overflow-hidden rounded-2xl bg-teal-50 sm:h-96" role="img" aria-label="Animated 3D AI support companion">
      <Fallback>
        <Canvas dpr={[1, 2]} camera={{ position: [0, 1.6, 1.25], fov: 32 }} onCreated={({ camera }) => camera.lookAt(0, 1.52, 0)}>
          <ambientLight intensity={1.6} />
          <directionalLight position={[2, 3, 4]} intensity={1.8} />
          <directionalLight position={[-3, 2, 1]} intensity={0.6} />
          <Suspense fallback={null}><Model {...props} /></Suspense>
        </Canvas>
        <Loading />
      </Fallback>
    </div>
  );
}
