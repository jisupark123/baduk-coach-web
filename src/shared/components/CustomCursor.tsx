'use client';

import { useEffect, useState } from 'react';
import { MousePointer2 } from 'lucide-react';

export default function CustomCursor() {
  const [mousePos, setMousePos] = useState({ x: -100, y: -100 });

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      // 아이콘이 마우스 포인터 정중앙에 오게 하려면 좌표 조절이 필요합니다.
      setMousePos({ x: e.clientX, y: e.clientY });
    };

    window.addEventListener('mousemove', handleMouseMove);

    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, []);

  return (
    <div
      className='pointer-events-none fixed top-0 left-0 z-9999 text-blue-500'
      style={{ transform: `translate(${mousePos.x}px, ${mousePos.y}px)` }}
      //   transition={{
      //     type: 'spring',
      //     damping: 20,
      //     stiffness: 250,
      //     mass: 0.5,
      //     restDelta: 0.001,
      //   }}
    >
      <MousePointer2 size={20} fill='#000000' stroke='white' strokeWidth={1} />
    </div>
  );
}
