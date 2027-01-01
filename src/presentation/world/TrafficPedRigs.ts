import { CreateSphere, TransformNode } from "../babylon";
import type { Mesh } from "../babylon";
import type { PedestrianKind } from "../../traffic/PedestrianSystem";
import { PED_BASE_HEIGHT_M, PED_HEIGHT, type PedRig, type TrafficKit } from "./TrafficKit";

export function buildPedRig(kit: TrafficKit, kind: PedestrianKind, id: number): PedRig {
    const root = new TransformNode(`traffic-ped-${kind}`, kit.scene);
    root.parent = kit.root;
    const shirtMeshes: Mesh[] = [];
    const skinMeshes: Mesh[] = [];
    const trouserMeshes: Mesh[] = [];
    const hairMeshes: Mesh[] = [];
    const legLeft = new TransformNode("traffic-ped-hip", kit.scene);
    legLeft.parent = root;
    legLeft.position.set(-0.095, 0.66, 0);
    const legRight = new TransformNode("traffic-ped-hip", kit.scene);
    legRight.parent = root;
    legRight.position.set(0.095, 0.66, 0);
    for (const pivot of [legLeft, legRight]) {
        const leg = kit.cylinder(
            "traffic-ped-leg",
            0.16,
            0.125,
            0.68,
            6,
            0,
            -0.34,
            0,
            kit.materials.rubber,
            pivot,
        );
        trouserMeshes.push(leg);
        kit.box("traffic-ped-shoe", 0.14, 0.07, 0.23, 0, -0.645, 0.05, kit.materials.rubber, pivot);
    }
    const body = kit.cylinder(
        "traffic-ped-body",
        0.35,
        0.41,
        0.58,
        8,
        0,
        0.98,
        0,
        kit.materials.rubber,
        root,
    );
    body.scaling.z = 0.64;
    shirtMeshes.push(body);
    for (const side of [-1, 1]) {
        const arm = kit.cylinder(
            "traffic-ped-arm",
            0.11,
            0.09,
            0.52,
            6,
            side * 0.245,
            0.97,
            0,
            kit.materials.rubber,
            root,
        );
        arm.rotation.z = side * 0.09;
        shirtMeshes.push(arm);
    }
    const head = CreateSphere("traffic-ped-head", { diameter: 0.235, segments: 8 }, kit.scene);
    head.position.set(0, 1.42, 0);
    head.material = kit.materials.rubber;
    head.parent = root;
    head.isPickable = false;
    skinMeshes.push(head);
    const hair = CreateSphere("traffic-ped-hair", { diameter: 0.255, segments: 8 }, kit.scene);
    hair.position.set(0, 1.47, -0.012);
    hair.scaling.set(1, 0.56, 1);
    hair.material = kit.materials.rubber;
    hair.parent = root;
    hair.isPickable = false;
    hairMeshes.push(hair);
    root.scaling.y = PED_HEIGHT[kind] / PED_BASE_HEIGHT_M;
    const rig: PedRig = {
        root,
        body,
        legLeft,
        legRight,
        shirtMeshes,
        skinMeshes,
        trouserMeshes,
        hairMeshes,
        phase: 0,
        kind,
    };
    kit.materials.applyPedLook(rig, id);
    return rig;
}
