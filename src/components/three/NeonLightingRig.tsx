"use client";
import { memo } from "react";
function NeonLightingRig(_: {
  heroAlertSeatId?: string | null;
  scrollProgressRef?: React.MutableRefObject<number>;
}) {
  return (
    <>
      <hemisphereLight args={["#f4f8ff", "#ffe2c7", 1.92]} />
      <directionalLight
        castShadow
        position={[19, 27, 20]}
        intensity={2.04}
        color="#fff0de"
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-26}
        shadow-camera-right={26}
        shadow-camera-top={19}
        shadow-camera-bottom={-26}
        shadow-camera-near={0.5}
        shadow-camera-far={83}
        shadow-bias={-0.00015}
        shadow-normalBias={0.023}
      />
      <directionalLight position={[-10, 8, -11]} intensity={0.58} color="#dfeaff" />
    </>
  );
}
export default memo(NeonLightingRig);
