import { type HTMLAttributes, type Ref, useRef, useState } from 'react';

export const useCardAnimation = () => {
  const pageXRef = useRef<null | number>(null);
  const pageYRef = useRef<null | number>(null);
  const [, setIsHovering] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const shineRef = useRef<HTMLDivElement>(null);

  const resetStyles = () => {
    if (ref.current) {
      ref.current.style.transform = '';
    }
    if (innerRef.current) {
      innerRef.current.style.transform = '';
    }
    if (shineRef.current) {
      shineRef.current.style.transform = '';
      shineRef.current.style.background = '';
    }
  };

  const applyStyles = () => {
    const pageX = pageXRef.current;
    const pageY = pageYRef.current;
    const ele = ref.current;

    if (pageX !== null && pageY !== null && ele) {
      const rootElemWidth =
        ele.clientWidth || ele.offsetWidth || ele.scrollWidth;
      const rootElemHeight =
        ele.clientHeight || ele.offsetHeight || ele.scrollHeight;

      const bodyScrollTop =
        document.body.scrollTop ||
        document.getElementsByTagName('html')[0].scrollTop;
      const bodyScrollLeft = document.body.scrollLeft;

      const offsets = ele.getBoundingClientRect();
      const wMultiple = 320 / rootElemWidth;
      const multiple = wMultiple * 0.05;
      const offsetX =
        0.52 - (pageX - offsets.left - bodyScrollLeft) / rootElemWidth;
      const offsetY =
        0.52 - (pageY - offsets.top - bodyScrollTop) / rootElemHeight;
      const dy = pageY - offsets.top - bodyScrollTop - rootElemHeight / 2;
      const dx = pageX - offsets.left - bodyScrollLeft - rootElemWidth / 2;
      const yRotate = (offsetX - dx) * multiple;
      const xRotate =
        (dy - offsetY) *
        (Math.min(offsets.width / offsets.height, 1) * multiple);
      const arad = Math.atan2(dy, dx);
      const rawAngle = (arad * 180) / Math.PI - 90;
      const angle = rawAngle < 0 ? rawAngle + 360 : rawAngle;

      const shine = `translateX(${offsetX - 0.1}px) translateY(${offsetY - 0.1}px)`;
      const shineBg = `linear-gradient(${angle}deg, rgba(255, 255, 255, ${
        ((pageY - offsets.top - bodyScrollTop) / rootElemHeight) * 0.2
      }) 0%, rgba(255, 255, 255, 0) 50%)`;

      const container = `rotateX(${xRotate}deg) rotateY(${yRotate}deg)`;
      const outerContainer = `perspective(${rootElemWidth * 2}px)`;

      ele.style.transform = outerContainer;
      if (innerRef.current) {
        innerRef.current.style.transform = container;
      }
      if (shineRef.current) {
        shineRef.current.style.transform = shine;
        shineRef.current.style.background = shineBg;
      }
    } else {
      resetStyles();
    }
  };

  const handleMove = ({ pageX, pageY }: { pageX: number; pageY: number }) => {
    pageXRef.current = pageX;
    pageYRef.current = pageY;
    applyStyles();
  };

  const handleTouchMove = (evt: any) => {
    evt.preventDefault();
    const { pageX, pageY } = evt.touches[0];
    handleMove({ pageX, pageY });
  };

  const handleEnter = () => {
    setIsHovering(true);
  };

  const handleLeave = () => {
    setIsHovering(false);
    pageXRef.current = null;
    pageYRef.current = null;
    resetStyles();
  };

  const outerProps: HTMLAttributes<HTMLDivElement> = {
    style: {
      transformStyle: 'preserve-3d',
    },
    onMouseEnter: handleEnter,
    onMouseLeave: handleLeave,
    onMouseMove: handleMove,
    onTouchMove: handleTouchMove,
    onTouchStart: handleEnter,
    onTouchEnd: handleLeave,
  };
  const outerRef = ref;

  const innerProps: HTMLAttributes<HTMLDivElement> & {
    ref: Ref<HTMLDivElement>;
  } = {
    ref: innerRef,
  };

  const shineDom = (
    <div
      ref={shineRef}
      className="rp-home-feature__item__shine"
      style={{
        position: 'absolute',
        userSelect: 'none',
        pointerEvents: 'none',
        top: '0',
        left: '0',
        right: '0',
        bottom: '0',
        borderRadius: '20px',
        zIndex: '8',
      }}
    />
  );

  return {
    outerProps,
    outerRef,
    innerProps,
    shineDom,
  };
};
