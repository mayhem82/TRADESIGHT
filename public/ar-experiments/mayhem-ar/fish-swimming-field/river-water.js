// Keep the school's upper envelope below a manually aligned flat surface.
export function riverWaterLevels({anchorY,rootY,offset,depth,schoolHeight}){
 return {surfaceY:anchorY+offset,guideY:offset-rootY,visualY:offset-rootY-depth-schoolHeight};
}
