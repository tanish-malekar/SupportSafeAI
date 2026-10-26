"use client";
import { Canvas, useFrame } from '@react-three/fiber';
import { useRef, type MutableRefObject } from 'react';
import type { Group, Mesh } from 'three';

function Figure({level, expression}: {level: MutableRefObject<number>; expression: string}) {
  const group = useRef<Group>(null), mouth = useRef<Mesh>(null);
  useFrame(({clock}) => {
    if (group.current) group.current.rotation.y = Math.sin(clock.elapsedTime * .45) * .12;
    if (mouth.current) mouth.current.scale.y = .10 + level.current * .7;
  });
  return <group ref={group} position={[0, -.25, 0]}>
    <mesh position={[0, -.6, 0]} scale={[.8, 1, .5]}><sphereGeometry args={[.7, 32, 32]}/><meshStandardMaterial color="#417b79"/></mesh>
    <mesh position={[0, .7, 0]} scale={[.83, 1, .8]}><sphereGeometry args={[.65, 48, 48]}/><meshStandardMaterial color="#bc8e72"/></mesh>
    {[-.22,.22].map(x => <mesh key={x} position={[x, .85, .47]}><sphereGeometry args={[.055, 16, 16]}/><meshStandardMaterial color="#253332"/></mesh>)}
    <mesh ref={mouth} position={[0, .43, .5]} scale={[.2,.1,.08]}><sphereGeometry args={[1, 24, 24]}/><meshStandardMaterial color={expression === 'concerned' ? '#75414a' : '#874c53'}/></mesh>
  </group>;
}
export default function SupportAvatar(props: {level: MutableRefObject<number>; expression: string}) {
  return <div className="h-80 rounded-2xl bg-teal-50" role="img" aria-label="Animated 3D AI support companion">
    <Canvas camera={{position:[0,.5,3.5], fov:40}}><ambientLight intensity={1.8}/><directionalLight position={[3,4,5]} intensity={2}/><Figure {...props}/></Canvas>
  </div>;
}
