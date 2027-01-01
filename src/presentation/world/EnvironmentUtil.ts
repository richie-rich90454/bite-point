import { Vector3 } from "../babylon";

export function simToBabylon(x: number, y: number, z: number): Vector3 {
    return new Vector3(y, z, x);
}
