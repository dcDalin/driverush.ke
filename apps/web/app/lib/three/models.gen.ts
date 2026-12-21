/**
 * Every 3D model's node and material names, as three's GLTFLoader names
 * them (`npm run models:types`, `scripts/model-types.ts`). Do not edit.
 */
import type { Bone, Group, Mesh, Object3D, SkinnedMesh } from "three";

export type ModelNames = {
  "/assets/board/cars/crossover-lite.glb": {
    nodes: {
      body: Group;
      crossover: Object3D;
      glass: Mesh;
      paint: Mesh;
      tail: Mesh;
      wheel_fl: Group;
      wheel_fr: Group;
      wheel_rl: Group;
      wheel_rr: Group;
    };
    materials:
      | "Black_CP@body"
      | "Black_SH_Map@body"
      | "Black_Shine@body"
      | "Chrome@body"
      | "Chrome@wheel"
      | "Chrome_Light@body"
      | "Chrome_RH"
      | "Glass@body"
      | "Glass_01@body"
      | "chrome_SH@body"
      | "glass"
      | "paint"
      | "red_glass@tail"
      | "xtMaterial__2367@body.front"
      | "xtMaterial__2367@body.rear"
      | "xtXlight1"
      | "xtXlight1@body"
      | "xtblack_plB4@body"
      | "xtblack_ref_lunguB1@wheel"
      | "xtluntaiB1@wheel"
      | "xtmetal_light1@body"
      | "xtvcturbo_text1";
  };
  "/assets/board/cars/crossover.glb": {
    nodes: {
      body: Group;
      crossover: Object3D;
      glass: Mesh;
      paint: Mesh;
      tail: Mesh;
      wheel_fl: Group;
      wheel_fr: Group;
      wheel_rl: Group;
      wheel_rr: Group;
    };
    materials:
      | "Black_CP@body"
      | "Black_SH_Map@body"
      | "Black_Shine@body"
      | "Chrome@body"
      | "Chrome@wheel"
      | "Chrome_Light@body"
      | "Chrome_RH"
      | "Glass@body"
      | "Glass_01@body"
      | "chrome_SH@body"
      | "glass"
      | "paint"
      | "red_glass@tail"
      | "xtMaterial__2367@body.front"
      | "xtMaterial__2367@body.rear"
      | "xtXlight1"
      | "xtXlight1@body"
      | "xtblack_plB4@body"
      | "xtblack_ref_lunguB1@wheel"
      | "xtluntaiB1@wheel"
      | "xtmetal_light1@body"
      | "xtvcturbo_text1";
  };
  "/assets/board/cars/hatchback-lite.glb": {
    nodes: {
      body: Group;
      glass: Mesh;
      hatchback: Object3D;
      paint: Mesh;
      tail: Mesh;
      wheel_fl: Group;
      wheel_fr: Group;
      wheel_rl: Group;
      wheel_rr: Group;
    };
    materials:
      | "Material.001@body"
      | "Material.001@body.grille"
      | "Material.001@body.head"
      | "Material.001@tail"
      | "Material.001@wheel"
      | "Material.003@wheel"
      | "Material.004@body"
      | "Material.004@wheel"
      | "glass"
      | "paint";
  };
  "/assets/board/cars/hatchback.glb": {
    nodes: {
      body: Group;
      glass: Mesh;
      hatchback: Object3D;
      paint: Mesh;
      tail: Mesh;
      wheel_fl: Group;
      wheel_fr: Group;
      wheel_rl: Group;
      wheel_rr: Group;
    };
    materials:
      | "Material.001@body"
      | "Material.001@body.grille"
      | "Material.001@body.head"
      | "Material.001@tail"
      | "Material.001@wheel"
      | "Material.003@wheel"
      | "Material.004@body"
      | "Material.004@wheel"
      | "glass"
      | "paint";
  };
  "/assets/board/cars/lorry-lite.glb": {
    nodes: {
      body: Group;
      glass: Mesh;
      lorry: Object3D;
      paint: Mesh;
      tail: Mesh;
      wheel_fl: Group;
      wheel_fr: Group;
      wheel_rl: Group;
      wheel_rr: Group;
    };
    materials:
      | "glass"
      | "mat_0.001@body"
      | "mat_23@body"
      | "mat_23@body.cabin"
      | "mat_23@body.corner"
      | "mat_23@body.fog"
      | "mat_23@body.grille"
      | "mat_23@body.head"
      | "mat_23@body.marker"
      | "mat_23@body.reverse"
      | "mat_23@body.top"
      | "mat_23@body.trim"
      | "mat_23@body.turn"
      | "mat_23@tail"
      | "mat_23@wheel"
      | "mat_23@wheel.tyre"
      | "paint";
  };
  "/assets/board/cars/lorry.glb": {
    nodes: {
      body: Group;
      glass: Mesh;
      lorry: Object3D;
      paint: Mesh;
      tail: Mesh;
      wheel_fl: Group;
      wheel_fr: Group;
      wheel_rl: Group;
      wheel_rr: Group;
    };
    materials:
      | "glass"
      | "mat_0.001@body"
      | "mat_23@body"
      | "mat_23@body.cabin"
      | "mat_23@body.corner"
      | "mat_23@body.fog"
      | "mat_23@body.grille"
      | "mat_23@body.head"
      | "mat_23@body.marker"
      | "mat_23@body.reverse"
      | "mat_23@body.top"
      | "mat_23@body.trim"
      | "mat_23@body.turn"
      | "mat_23@tail"
      | "mat_23@wheel"
      | "mat_23@wheel.tyre"
      | "paint";
  };
  "/assets/board/cars/pickup-lite.glb": {
    nodes: {
      body: Group;
      glass: Mesh;
      paint: Mesh;
      pickup: Object3D;
      tail: Mesh;
      wheel_fl: Group;
      wheel_fr: Group;
      wheel_rl: Group;
      wheel_rr: Group;
    };
    materials:
      | "Color_M07@body"
      | "glass"
      | "paint"
      | "vpc_v1_006_03@body"
      | "vpc_v1_006_05@body"
      | "vpc_v1_006_06@body"
      | "vpc_v1_006_07@body"
      | "vpc_v1_006_07@body.plate"
      | "vpc_v1_006_08@body"
      | "vpc_v1_006_08@wheel"
      | "vpc_v1_006_09@tail"
      | "vpc_v1_006_10@body"
      | "vpc_v1_006_10@body.tail"
      | "vpc_v1_006_12@body"
      | "vpc_v1_006_14@body"
      | "vpc_v1_006_16@body"
      | "vpc_v1_006_17@body"
      | "vpc_v1_006_18@body"
      | "vpc_v1_006_19@body"
      | "vpc_v1_006_23@wheel"
      | "vpc_v1_006_25@wheel"
      | "vpc_v1_006_27@wheel";
  };
  "/assets/board/cars/pickup.glb": {
    nodes: {
      body: Group;
      glass: Mesh;
      paint: Mesh;
      pickup: Object3D;
      tail: Mesh;
      wheel_fl: Group;
      wheel_fr: Group;
      wheel_rl: Group;
      wheel_rr: Group;
    };
    materials:
      | "Color_M07@body"
      | "glass"
      | "paint"
      | "vpc_v1_006_03@body"
      | "vpc_v1_006_05@body"
      | "vpc_v1_006_06@body"
      | "vpc_v1_006_07@body"
      | "vpc_v1_006_07@body.plate"
      | "vpc_v1_006_08@body"
      | "vpc_v1_006_08@wheel"
      | "vpc_v1_006_09@tail"
      | "vpc_v1_006_10@body"
      | "vpc_v1_006_10@body.tail"
      | "vpc_v1_006_12@body"
      | "vpc_v1_006_14@body"
      | "vpc_v1_006_16@body"
      | "vpc_v1_006_17@body"
      | "vpc_v1_006_18@body"
      | "vpc_v1_006_19@body"
      | "vpc_v1_006_23@wheel"
      | "vpc_v1_006_25@wheel"
      | "vpc_v1_006_27@wheel";
  };
  "/assets/board/cars/saloon-lite.glb": {
    nodes: {
      body: Group;
      glass: Mesh;
      paint: Mesh;
      saloon: Object3D;
      tail: Mesh;
      wheel_fl: Group;
      wheel_fr: Group;
      wheel_rl: Group;
      wheel_rr: Group;
    };
    materials:
      | "Material.003@body"
      | "Material.005@tail"
      | "Material.011"
      | "Material.013@wheel"
      | "Material.014"
      | "glass"
      | "invisible_dark"
      | "klosz@body"
      | "main_paint@body"
      | "main_paint@wheel"
      | "miror@body"
      | "paint"
      | "plastic1"
      | "tyre_side";
  };
  "/assets/board/cars/saloon.glb": {
    nodes: {
      body: Group;
      glass: Mesh;
      paint: Mesh;
      saloon: Object3D;
      tail: Mesh;
      wheel_fl: Group;
      wheel_fr: Group;
      wheel_rl: Group;
      wheel_rr: Group;
    };
    materials:
      | "Material.003@body"
      | "Material.005@tail"
      | "Material.011"
      | "Material.013@wheel"
      | "Material.014"
      | "glass"
      | "invisible_dark"
      | "klosz@body"
      | "main_paint@body"
      | "main_paint@wheel"
      | "miror@body"
      | "paint"
      | "plastic1"
      | "tyre_side";
  };
  "/assets/board/cars/suv-lite.glb": {
    nodes: {
      body: Group;
      glass: Mesh;
      paint: Mesh;
      suv: Object3D;
      tail: Mesh;
      wheel_fl: Group;
      wheel_fr: Group;
      wheel_rl: Group;
      wheel_rr: Group;
    };
    materials:
      | "Color_001@body"
      | "Material__1388@body"
      | "Material__1388@wheel"
      | "Material__1388@wheel.tyre"
      | "Material__1389@body"
      | "Material__1389@wheel.spokes"
      | "Material__1390@wheel"
      | "Material__1390@wheel.spokes"
      | "Material__1393@body"
      | "Material__1398@body"
      | "Material__1399@body"
      | "Material__1400@body"
      | "Material__1402@body"
      | "Material__1402@body.front"
      | "Material__1404@body"
      | "Material__1405@body"
      | "Material__1408@body"
      | "Material__1409@body"
      | "Material__1410@body"
      | "Material__1412@body"
      | "Material__1428@body"
      | "Material__1434@body"
      | "Material__1435@body"
      | "Material__1435@body.front"
      | "Material__1436@body"
      | "Material__1437@body"
      | "Material__1438@body"
      | "Material__1440@body"
      | "Material__1458@body"
      | "Material__1460@body"
      | "Material__1498@body"
      | "Material__1567@tail"
      | "glass"
      | "paint"
      | "tinted_window@body"
      | "tinted_window@wheel"
      | "tinted_window@wheel.spokes"
      | "tinted_window@wheel.tyre";
  };
  "/assets/board/cars/suv.glb": {
    nodes: {
      body: Group;
      glass: Mesh;
      paint: Mesh;
      suv: Object3D;
      tail: Mesh;
      wheel_fl: Group;
      wheel_fr: Group;
      wheel_rl: Group;
      wheel_rr: Group;
    };
    materials:
      | "Color_001@body"
      | "Material__1388@body"
      | "Material__1388@wheel"
      | "Material__1388@wheel.tyre"
      | "Material__1389@body"
      | "Material__1389@wheel.spokes"
      | "Material__1390@wheel"
      | "Material__1390@wheel.spokes"
      | "Material__1393@body"
      | "Material__1398@body"
      | "Material__1399@body"
      | "Material__1400@body"
      | "Material__1402@body"
      | "Material__1402@body.front"
      | "Material__1404@body"
      | "Material__1405@body"
      | "Material__1408@body"
      | "Material__1409@body"
      | "Material__1410@body"
      | "Material__1412@body"
      | "Material__1428@body"
      | "Material__1434@body"
      | "Material__1435@body"
      | "Material__1435@body.front"
      | "Material__1436@body"
      | "Material__1437@body"
      | "Material__1438@body"
      | "Material__1440@body"
      | "Material__1458@body"
      | "Material__1460@body"
      | "Material__1498@body"
      | "Material__1567@tail"
      | "glass"
      | "paint"
      | "tinted_window@body"
      | "tinted_window@wheel"
      | "tinted_window@wheel.spokes"
      | "tinted_window@wheel.tyre";
  };
  "/assets/board/cars/van-lite.glb": {
    nodes: {
      body: Group;
      glass: Mesh;
      lamps: Mesh;
      paint: Mesh;
      tail: Mesh;
      van: Object3D;
      wheel_fl: Group;
      wheel_fr: Group;
      wheel_rl: Group;
      wheel_rr: Group;
    };
    materials:
      | "BADGE_CHROME"
      | "bottom_black"
      | "brake_lights@tail"
      | "chrome"
      | "glass"
      | "glass@glass.0"
      | "headlight@body"
      | "hubcaps@wheel"
      | "indicator_light@body"
      | "paint"
      | "reverse_lights@body"
      | "rubber@wheel"
      | "secondary@body"
      | "tail_light_glass_white"
      | "third_brake_light_glass"
      | "wheel@wheel";
  };
  "/assets/board/cars/van.glb": {
    nodes: {
      body: Group;
      glass: Mesh;
      lamps: Mesh;
      paint: Mesh;
      tail: Mesh;
      van: Object3D;
      wheel_fl: Group;
      wheel_fr: Group;
      wheel_rl: Group;
      wheel_rr: Group;
    };
    materials:
      | "BADGE_CHROME"
      | "bottom_black"
      | "brake_lights@tail"
      | "chrome"
      | "glass"
      | "glass@glass.0"
      | "headlight@body"
      | "hubcaps@wheel"
      | "indicator_light@body"
      | "paint"
      | "reverse_lights@body"
      | "rubber@wheel"
      | "secondary@body"
      | "tail_light_glass_white"
      | "third_brake_light_glass"
      | "wheel@wheel";
  };
  "/assets/board/cars/wagon-lite.glb": {
    nodes: {
      body: Group;
      glass: Mesh;
      paint: Mesh;
      tail: Mesh;
      wagon: Object3D;
      wheel_fl: Group;
      wheel_fr: Group;
      wheel_rl: Group;
      wheel_rr: Group;
    };
    materials:
      | "Color_C01@body"
      | "Turn_Signal_Reflector"
      | "glass"
      | "light1"
      | "light1@body.badge"
      | "light1@body.head"
      | "light1@body.panel"
      | "light1@body.reverse"
      | "light1@wheel"
      | "material_4@body"
      | "material_4@wheel"
      | "paint"
      | "tail1@tail"
      | "wheel1@wheel"
      | "window1";
  };
  "/assets/board/cars/wagon.glb": {
    nodes: {
      body: Group;
      glass: Mesh;
      paint: Mesh;
      tail: Mesh;
      wagon: Object3D;
      wheel_fl: Group;
      wheel_fr: Group;
      wheel_rl: Group;
      wheel_rr: Group;
    };
    materials:
      | "Color_C01@body"
      | "Turn_Signal_Reflector"
      | "glass"
      | "light1"
      | "light1@body.badge"
      | "light1@body.head"
      | "light1@body.panel"
      | "light1@body.reverse"
      | "light1@wheel"
      | "material_4@body"
      | "material_4@wheel"
      | "paint"
      | "tail1@tail"
      | "wheel1@wheel"
      | "window1";
  };
  "/assets/lesson/cabin/billboard.527a69d9d6.glb": {
    nodes: {
      "billboard-root": Object3D;
      face: Mesh;
      frame: Mesh;
    };
    materials: "billboard" | "face";
  };
  "/assets/lesson/cabin/cabin-low.901ef1e876.glb": {
    nodes: {
      anchor_clutch: Object3D;
      anchor_gate: Object3D;
      belt: Object3D;
      belt_shape: Mesh;
      cabin: Group;
      "cabin-root": Object3D;
      cluster: Group;
      glass: Mesh;
      handbrake: Object3D;
      handbrake_shape: Mesh;
      headrest: Object3D;
      headrest_shape: Group;
      lamp_drl: Group;
      lamp_high: Group;
      lamp_housing: Mesh;
      lamp_indicator_left: Group;
      lamp_indicator_right: Group;
      lamp_lens: Mesh;
      lamp_low: Group;
      lamp_rear_indicator_left: Mesh;
      lamp_rear_indicator_right: Mesh;
      lamp_repeater_left: Mesh;
      lamp_repeater_right: Mesh;
      lamp_reverse: Mesh;
      lamp_tail: Mesh;
      mirror_left: Object3D;
      mirror_left_shape: Mesh;
      mirror_rear: Object3D;
      mirror_rear_shape: Mesh;
      mirror_right: Object3D;
      mirror_right_shape: Mesh;
      needle: Object3D;
      needle_shape: Mesh;
      paint: Mesh;
      pedal_accel: Object3D;
      pedal_accel_shape: Group;
      pedal_brake: Object3D;
      pedal_brake_shape: Group;
      revs: Object3D;
      revs_shape: Mesh;
      seat: Object3D;
      seat_back: Object3D;
      seat_back_shape: Group;
      seat_shape: Group;
      selector: Object3D;
      selector_shape: Group;
      stalk_indicator: Object3D;
      stalk_indicator_shape: Group;
      stalk_wiper: Object3D;
      stalk_wiper_shape: Group;
      wheel: Object3D;
      wheel_shape: Group;
      wheels: Group;
    };
    materials:
      | "M_Steering_wheel"
      | "M_dashboard"
      | "M_dashboard.001"
      | "Material.003"
      | "Material.005"
      | "Material.011"
      | "Material.013"
      | "Material.014"
      | "Material.016"
      | "Material.019"
      | "Material.020"
      | "Material.021"
      | "Material.026"
      | "belts"
      | "car_plastic_grainy_gray"
      | "carpet.002"
      | "dark_plastic_grainy"
      | "fabric_high"
      | "glass"
      | "klosz"
      | "leather"
      | "main_paint"
      | "main_paint.001"
      | "miror"
      | "plastic1"
      | "screen"
      | "seat_fabric"
      | "smal_screen"
      | "speaker"
      | "tyre_side";
  };
  "/assets/lesson/cabin/cabin.954953a3fb.glb": {
    nodes: {
      anchor_clutch: Object3D;
      anchor_gate: Object3D;
      belt: Object3D;
      belt_shape: Mesh;
      cabin: Group;
      "cabin-root": Object3D;
      cluster: Group;
      glass: Mesh;
      handbrake: Object3D;
      handbrake_shape: Mesh;
      headrest: Object3D;
      headrest_shape: Group;
      lamp_drl: Group;
      lamp_high: Group;
      lamp_housing: Mesh;
      lamp_indicator_left: Group;
      lamp_indicator_right: Group;
      lamp_lens: Mesh;
      lamp_low: Group;
      lamp_rear_indicator_left: Mesh;
      lamp_rear_indicator_right: Mesh;
      lamp_repeater_left: Mesh;
      lamp_repeater_right: Mesh;
      lamp_reverse: Mesh;
      lamp_tail: Mesh;
      mirror_left: Object3D;
      mirror_left_shape: Mesh;
      mirror_rear: Object3D;
      mirror_rear_shape: Mesh;
      mirror_right: Object3D;
      mirror_right_shape: Mesh;
      needle: Object3D;
      needle_shape: Mesh;
      paint: Mesh;
      pedal_accel: Object3D;
      pedal_accel_shape: Group;
      pedal_brake: Object3D;
      pedal_brake_shape: Group;
      revs: Object3D;
      revs_shape: Mesh;
      seat: Object3D;
      seat_back: Object3D;
      seat_back_shape: Group;
      seat_shape: Group;
      selector: Object3D;
      selector_shape: Group;
      stalk_indicator: Object3D;
      stalk_indicator_shape: Group;
      stalk_wiper: Object3D;
      stalk_wiper_shape: Group;
      wheel: Object3D;
      wheel_shape: Group;
      wheels: Group;
    };
    materials:
      | "M_Steering_wheel"
      | "M_dashboard"
      | "M_dashboard.001"
      | "Material.003"
      | "Material.005"
      | "Material.011"
      | "Material.013"
      | "Material.014"
      | "Material.016"
      | "Material.019"
      | "Material.020"
      | "Material.021"
      | "Material.026"
      | "belts"
      | "car_plastic_grainy_gray"
      | "carpet.002"
      | "dark_plastic_grainy"
      | "fabric_high"
      | "glass"
      | "klosz"
      | "leather"
      | "main_paint"
      | "main_paint.001"
      | "miror"
      | "plastic1"
      | "screen"
      | "seat_fabric"
      | "smal_screen"
      | "speaker"
      | "tyre_side";
  };
  "/assets/lesson/world/animal-chicken.1208301f02.glb": {
    nodes: {
      Bip01: Object3D;
      chicken_Head: Bone;
      chicken_L_Calf: Bone;
      chicken_L_Clavicle: Bone;
      chicken_L_Finger0: Bone;
      chicken_L_Foot: Bone;
      chicken_L_Forearm: Bone;
      chicken_L_Hand: Bone;
      chicken_L_Thigh: Bone;
      chicken_L_Toe0: Bone;
      chicken_L_Toe1: Bone;
      chicken_L_UpperArm: Bone;
      chicken_Mouth: Bone;
      chicken_Neck: Bone;
      chicken_Neck1: Bone;
      chicken_Neck2: Bone;
      chicken_Pelvis: Bone;
      chicken_R_Calf: Bone;
      chicken_R_Clavicle: Bone;
      chicken_R_Finger0: Bone;
      chicken_R_Foot: Bone;
      chicken_R_Forearm: Bone;
      chicken_R_Hand: Bone;
      chicken_R_Thigh: Bone;
      chicken_R_Toe0: Bone;
      chicken_R_Toe1: Bone;
      chicken_R_UpperArm: Bone;
      chicken_Spine: Bone;
      chicken_Tail: Bone;
      MESH_chicken_brown_1658: SkinnedMesh;
      RootNode: Object3D;
    };
    materials: "chicken_brown";
  };
  "/assets/lesson/world/animal-cow.932b451a82.glb": {
    nodes: {
      Bip01: Object3D;
      cow_Ear_L: Bone;
      cow_Ear_R: Bone;
      cow_Head: Bone;
      cow_L_Calf: Bone;
      cow_L_Clavicle: Bone;
      cow_L_Finger0: Bone;
      cow_L_Finger01: Bone;
      cow_L_Foot: Bone;
      cow_L_Forearm: Bone;
      cow_L_Hand: Bone;
      cow_L_Thigh: Bone;
      cow_L_Toe0: Bone;
      cow_L_Toe01: Bone;
      cow_L_UpperArm: Bone;
      cow_Neck: Bone;
      cow_Neck1: Bone;
      cow_Neck2: Bone;
      cow_Pelvis: Bone;
      cow_R_Calf: Bone;
      cow_R_Clavicle: Bone;
      cow_R_Finger0: Bone;
      cow_R_Finger01: Bone;
      cow_R_Foot: Bone;
      cow_R_Forearm: Bone;
      cow_R_Hand: Bone;
      cow_R_Thigh: Bone;
      cow_R_Toe0: Bone;
      cow_R_Toe01: Bone;
      cow_R_UpperArm: Bone;
      cow_Spine: Bone;
      cow_Spine1: Bone;
      cow_Spine2: Bone;
      cow_Tail: Bone;
      cow_Tail1: Bone;
      cow_Tail2: Bone;
      cow_Tail3: Bone;
      cow_Tail4: Bone;
      cow_Xtra_Eye_L: Bone;
      cow_Xtra_Eye_R: Bone;
      cow_Xtra_Helper: Bone;
      cow_Xtra_Mouth: Bone;
      MESH_cow_brown_2564: SkinnedMesh;
      RootNode: Object3D;
    };
    materials: "cow_brown";
  };
  "/assets/lesson/world/animal-donkey.6b7d7319d3.glb": {
    nodes: {
      Bip01: Object3D;
      donkey_Ear_L: Bone;
      donkey_Ear_R: Bone;
      donkey_Head: Bone;
      donkey_L_Calf: Bone;
      donkey_L_Clavicle: Bone;
      donkey_L_Finger0: Bone;
      donkey_L_Finger01: Bone;
      donkey_L_Foot: Bone;
      donkey_L_Forearm: Bone;
      donkey_L_Hand: Bone;
      donkey_L_Thigh: Bone;
      donkey_L_Toe0: Bone;
      donkey_L_Toe01: Bone;
      donkey_L_UpperArm: Bone;
      donkey_Neck: Bone;
      donkey_Neck1: Bone;
      donkey_Neck2: Bone;
      donkey_Pelvis: Bone;
      donkey_R_Calf: Bone;
      donkey_R_Clavicle: Bone;
      donkey_R_Finger0: Bone;
      donkey_R_Finger01: Bone;
      donkey_R_Foot: Bone;
      donkey_R_Forearm: Bone;
      donkey_R_Hand: Bone;
      donkey_R_Thigh: Bone;
      donkey_R_Toe0: Bone;
      donkey_R_Toe01: Bone;
      donkey_R_UpperArm: Bone;
      donkey_Spine: Bone;
      donkey_Spine1: Bone;
      donkey_Spine2: Bone;
      donkey_Tail: Bone;
      donkey_Tail1: Bone;
      donkey_Tail2: Bone;
      donkey_Tail3: Bone;
      donkey_Xtra_Eye_L: Bone;
      donkey_Xtra_Eye_R: Bone;
      donkey_Xtra_mouth: Bone;
      MESH_donkey_gray_2574: SkinnedMesh;
      RootNode: Object3D;
    };
    materials: "donkey_grey";
  };
  "/assets/lesson/world/animal-goat.5698dcf205.glb": {
    nodes: {
      Bip01: Object3D;
      goat_Ear_L: Bone;
      goat_Ear_R: Bone;
      goat_Head: Bone;
      goat_L_Calf: Bone;
      goat_L_Clavicle: Bone;
      goat_L_Finger0: Bone;
      goat_L_Foot: Bone;
      goat_L_Forearm: Bone;
      goat_L_Hand: Bone;
      goat_L_Thigh: Bone;
      goat_L_Toe0: Bone;
      goat_L_UpperArm: Bone;
      goat_Neck: Bone;
      goat_Neck1: Bone;
      goat_Neck2: Bone;
      goat_Pelvis: Bone;
      goat_R_Calf: Bone;
      goat_R_Clavicle: Bone;
      goat_R_Finger0: Bone;
      goat_R_Foot: Bone;
      goat_R_Forearm: Bone;
      goat_R_Hand: Bone;
      goat_R_Thigh: Bone;
      goat_R_Toe0: Bone;
      goat_R_UpperArm: Bone;
      goat_Spine: Bone;
      goat_Spine1: Bone;
      goat_Spine2: Bone;
      goat_Tail: Bone;
      goat_Xtra_Eye_L: Bone;
      goat_Xtra_Eye_R: Bone;
      goat_Xtra_Mouth: Bone;
      MESH_goat_brown_2536: SkinnedMesh;
      RootNode: Object3D;
    };
    materials: "goat_brown";
  };
  "/assets/lesson/world/model-acacia.ce6389549e.glb": {
    nodes: {
      acacia_branch_1: Object3D;
      acacia_branch_1_acacia_branch_1Mat_0: Mesh;
      acaciafbx: Object3D;
      bark05_0: Object3D;
      bark05_0_bark05_0Mat_0: Mesh;
      RootNode: Object3D;
      Sketchfab_model: Object3D;
    };
    materials: "acacia_branch_1Mat" | "bark05_0Mat";
  };
  "/assets/lesson/world/model-barrier.caa341873f.glb": {
    nodes: {
      concrete_road_barrier_LOD_0fbx: Object3D;
      road_barrier_mid_poly: Object3D;
      road_barrier_mid_poly_concreteRoadBarrier_low_0: Mesh;
      RootNode: Object3D;
      Sketchfab_model: Object3D;
    };
    materials: "concreteRoadBarrier_low";
  };
  "/assets/lesson/world/model-boda.bd6cdc70d6.glb": {
    nodes: {
      chasis034: Object3D;
      Collada_visual_scene_group: Object3D;
      defaultMaterial: Mesh;
      defaultMaterial_1: Mesh;
      defaultMaterial_2: Mesh;
      defaultMaterial_3: Mesh;
      defaultMaterial_4: Mesh;
      defaultMaterial_5: Mesh;
      defaultMaterial_6: Mesh;
      Sketchfab_model: Object3D;
    };
    materials:
      | "aluminio"
      | "aluminio_0"
      | "caucho"
      | "glass"
      | "luces"
      | "plastico"
      | "plastico_0";
  };
  "/assets/lesson/world/model-zebu.73723307f6.glb": {
    nodes: {
      _rootJoint: Bone;
      "121d89148bbc447c81c5b2ecff4377eefbx": Object3D;
      Armature001: Object3D;
      Object_10: SkinnedMesh;
      Object_11: SkinnedMesh;
      Object_12: Object3D;
      Object_2: Object3D;
      Object_6: Object3D;
      Object_9: SkinnedMesh;
      Quadruped_Skeleton_01: Bone;
      Quadruped_Skeleton_BLFemur_038: Bone;
      Quadruped_Skeleton_BLFootBone1_043: Bone;
      Quadruped_Skeleton_BLFootBone2_044: Bone;
      Quadruped_Skeleton_BLFootBone3_045: Bone;
      Quadruped_Skeleton_BLFootBone3_end_064: Bone;
      Quadruped_Skeleton_BLFootRoot_042: Bone;
      Quadruped_Skeleton_BLLegRoot_037: Bone;
      Quadruped_Skeleton_BLMetarsal_040: Bone;
      Quadruped_Skeleton_BLTibia_039: Bone;
      Quadruped_Skeleton_BRFemur_047: Bone;
      Quadruped_Skeleton_BRFootBone1_052: Bone;
      Quadruped_Skeleton_BRFootBone2_053: Bone;
      Quadruped_Skeleton_BRFootBone3_054: Bone;
      Quadruped_Skeleton_BRFootBone3_end_065: Bone;
      Quadruped_Skeleton_BRFootRoot_051: Bone;
      Quadruped_Skeleton_BRLegRoot_046: Bone;
      Quadruped_Skeleton_BRMetarsal_049: Bone;
      Quadruped_Skeleton_BRTibia_048: Bone;
      Quadruped_Skeleton_Chest_08: Bone;
      Quadruped_Skeleton_Chest1_036: Bone;
      Quadruped_Skeleton_Chest1_end_063: Bone;
      Quadruped_Skeleton_ChestEffector_09: Bone;
      Quadruped_Skeleton_eff_012: Bone;
      Quadruped_Skeleton_eff1_023: Bone;
      Quadruped_Skeleton_eff2_041: Bone;
      Quadruped_Skeleton_eff4_050: Bone;
      Quadruped_Skeleton_eff6_027: Bone;
      Quadruped_Skeleton_eff7_016: Bone;
      Quadruped_Skeleton_GlobalSRT_02: Bone;
      Quadruped_Skeleton_LFootBone1_029: Bone;
      Quadruped_Skeleton_LFootBone2_030: Bone;
      Quadruped_Skeleton_LFootBone3_031: Bone;
      Quadruped_Skeleton_LFootBone3_end_062: Bone;
      Quadruped_Skeleton_LFootRoot_028: Bone;
      Quadruped_Skeleton_LRoot_024: Bone;
      Quadruped_Skeleton_LShin_026: Bone;
      Quadruped_Skeleton_LShoulder_022: Bone;
      Quadruped_Skeleton_LShoulderRoot_021: Bone;
      Quadruped_Skeleton_LThigh_025: Bone;
      Quadruped_Skeleton_RFootBone1_018: Bone;
      Quadruped_Skeleton_RFootBone2_019: Bone;
      Quadruped_Skeleton_RFootBone3_020: Bone;
      Quadruped_Skeleton_RFootBone3_end_061: Bone;
      Quadruped_Skeleton_RFootRoot_017: Bone;
      Quadruped_Skeleton_root3_055: Bone;
      Quadruped_Skeleton_RRoot_013: Bone;
      Quadruped_Skeleton_RShin_015: Bone;
      Quadruped_Skeleton_RShoulder_011: Bone;
      Quadruped_Skeleton_RShoulderRoot_010: Bone;
      Quadruped_Skeleton_RThigh_014: Bone;
      Quadruped_Skeleton_Spine1_05: Bone;
      Quadruped_Skeleton_Spine2_06: Bone;
      Quadruped_Skeleton_Spine3_07: Bone;
      Quadruped_Skeleton_Spine4_033: Bone;
      Quadruped_Skeleton_Spine5_034: Bone;
      Quadruped_Skeleton_Spine6_035: Bone;
      Quadruped_Skeleton_SpineRoot_04: Bone;
      Quadruped_Skeleton_SpineRoot1_032: Bone;
      Quadruped_Skeleton_Tail1_056: Bone;
      Quadruped_Skeleton_Tail2_00: Bone;
      Quadruped_Skeleton_Tail3_057: Bone;
      Quadruped_Skeleton_Tail4_058: Bone;
      Quadruped_Skeleton_Tail5_059: Bone;
      Quadruped_Skeleton_Tail6_060: Bone;
      Quadruped_Skeleton_Tail6_end_066: Bone;
      Quadruped_Skeleton_UpperBody_03: Bone;
      RootNode: Object3D;
      Sketchfab_model: Object3D;
    };
    materials: "Bull" | "Horns" | "Zebu";
  };
  "/assets/lesson/world/person-child.a98122d330.glb": {
    nodes: {
      Bip02: Object3D;
      Bip02_Head: Bone;
      Bip02_L_Calf: Bone;
      Bip02_L_Clavicle: Bone;
      Bip02_L_Finger0: Bone;
      Bip02_L_Finger01: Bone;
      Bip02_L_Finger02: Bone;
      Bip02_L_Finger1: Bone;
      Bip02_L_Finger11: Bone;
      Bip02_L_Finger12: Bone;
      Bip02_L_Finger2: Bone;
      Bip02_L_Finger21: Bone;
      Bip02_L_Finger22: Bone;
      Bip02_L_Finger3: Bone;
      Bip02_L_Finger31: Bone;
      Bip02_L_Finger32: Bone;
      Bip02_L_Finger4: Bone;
      Bip02_L_Finger41: Bone;
      Bip02_L_Finger42: Bone;
      Bip02_L_Foot: Bone;
      Bip02_L_Forearm: Bone;
      Bip02_L_Hand: Bone;
      Bip02_L_Thigh: Bone;
      Bip02_L_Toe0: Bone;
      Bip02_L_UpperArm: Bone;
      Bip02_LCaninus: Bone;
      Bip02_LCheek: Bone;
      Bip02_LEye: Bone;
      Bip02_LEyeBlinkBottom: Bone;
      Bip02_LEyeBlinkTop: Bone;
      Bip02_LInnerEyebrow: Bone;
      Bip02_LMasseter: Bone;
      Bip02_LMouthBottom: Bone;
      Bip02_LMouthCorner: Bone;
      Bip02_LOuterEyebrow: Bone;
      Bip02_LUpperlip: Bone;
      Bip02_MBottomLip: Bone;
      Bip02_MJaw: Bone;
      Bip02_MMiddleEyebrow: Bone;
      Bip02_MNose: Bone;
      Bip02_MTongue: Bone;
      Bip02_MUpperLip: Bone;
      Bip02_Neck: Bone;
      Bip02_Pelvis: Bone;
      Bip02_R_Calf: Bone;
      Bip02_R_Clavicle: Bone;
      Bip02_R_Finger0: Bone;
      Bip02_R_Finger01: Bone;
      Bip02_R_Finger02: Bone;
      Bip02_R_Finger1: Bone;
      Bip02_R_Finger11: Bone;
      Bip02_R_Finger12: Bone;
      Bip02_R_Finger2: Bone;
      Bip02_R_Finger21: Bone;
      Bip02_R_Finger22: Bone;
      Bip02_R_Finger3: Bone;
      Bip02_R_Finger31: Bone;
      Bip02_R_Finger32: Bone;
      Bip02_R_Finger4: Bone;
      Bip02_R_Finger41: Bone;
      Bip02_R_Finger42: Bone;
      Bip02_R_Foot: Bone;
      Bip02_R_Forearm: Bone;
      Bip02_R_Hand: Bone;
      Bip02_R_Thigh: Bone;
      Bip02_R_Toe0: Bone;
      Bip02_R_UpperArm: Bone;
      Bip02_RCaninus: Bone;
      Bip02_RCheek: Bone;
      Bip02_REye: Bone;
      Bip02_REyeBlinkBottom: Bone;
      Bip02_REyeBlinkTop: Bone;
      Bip02_RInnerEyebrow: Bone;
      Bip02_RMasseter: Bone;
      Bip02_RMouthBottom: Bone;
      Bip02_RMouthCorner: Bone;
      Bip02_ROuterEyebrow: Bone;
      Bip02_RUpperlip: Bone;
      Bip02_Spine: Bone;
      Bip02_Spine1: Bone;
      Bip02_Spine2: Bone;
      cm012_hipoly_81_bones: Group;
      RootNode: Object3D;
    };
    materials: "cm012_body" | "cm012_head";
  };
  "/assets/lesson/world/person-man-2.a53c2af7d0.glb": {
    nodes: {
      Bip01: Object3D;
      Bip01_Footsteps: Object3D;
      Bip01_Head: Bone;
      Bip01_L_Calf: Bone;
      Bip01_L_Clavicle: Bone;
      Bip01_L_Finger0: Bone;
      Bip01_L_Finger01: Bone;
      Bip01_L_Finger02: Bone;
      Bip01_L_Finger1: Bone;
      Bip01_L_Finger11: Bone;
      Bip01_L_Finger12: Bone;
      Bip01_L_Finger2: Bone;
      Bip01_L_Finger21: Bone;
      Bip01_L_Finger22: Bone;
      Bip01_L_Finger3: Bone;
      Bip01_L_Finger31: Bone;
      Bip01_L_Finger32: Bone;
      Bip01_L_Finger4: Bone;
      Bip01_L_Finger41: Bone;
      Bip01_L_Finger42: Bone;
      Bip01_L_Foot: Bone;
      Bip01_L_Forearm: Bone;
      Bip01_L_Hand: Bone;
      Bip01_L_Thigh: Bone;
      Bip01_L_Toe0: Bone;
      Bip01_L_UpperArm: Bone;
      Bip01_LCaninus: Bone;
      Bip01_LCheek: Bone;
      Bip01_LEye: Bone;
      Bip01_LEyeBlinkBottom: Bone;
      Bip01_LEyeBlinkTop: Bone;
      Bip01_LInnerEyebrow: Bone;
      Bip01_LMasseter: Bone;
      Bip01_LMouthBottom: Bone;
      Bip01_LMouthCorner: Bone;
      Bip01_LOuterEyebrow: Bone;
      Bip01_LUpperlip: Bone;
      Bip01_MBottomLip: Bone;
      Bip01_MJaw: Bone;
      Bip01_MMiddleEyebrow: Bone;
      Bip01_MNose: Bone;
      Bip01_MTongue: Bone;
      Bip01_MUpperLip: Bone;
      Bip01_Neck: Bone;
      Bip01_Pelvis: Bone;
      Bip01_R_Calf: Bone;
      Bip01_R_Clavicle: Bone;
      Bip01_R_Finger0: Bone;
      Bip01_R_Finger01: Bone;
      Bip01_R_Finger02: Bone;
      Bip01_R_Finger1: Bone;
      Bip01_R_Finger11: Bone;
      Bip01_R_Finger12: Bone;
      Bip01_R_Finger2: Bone;
      Bip01_R_Finger21: Bone;
      Bip01_R_Finger22: Bone;
      Bip01_R_Finger3: Bone;
      Bip01_R_Finger31: Bone;
      Bip01_R_Finger32: Bone;
      Bip01_R_Finger4: Bone;
      Bip01_R_Finger41: Bone;
      Bip01_R_Finger42: Bone;
      Bip01_R_Foot: Bone;
      Bip01_R_Forearm: Bone;
      Bip01_R_Hand: Bone;
      Bip01_R_Thigh: Bone;
      Bip01_R_Toe0: Bone;
      Bip01_R_UpperArm: Bone;
      Bip01_RCaninus: Bone;
      Bip01_RCheek: Bone;
      Bip01_REye: Bone;
      Bip01_REyeBlinkBottom: Bone;
      Bip01_REyeBlinkTop: Bone;
      Bip01_RInnerEyebrow: Bone;
      Bip01_RMasseter: Bone;
      Bip01_RMouthBottom: Bone;
      Bip01_RMouthCorner: Bone;
      Bip01_ROuterEyebrow: Bone;
      Bip01_RUpperlip: Bone;
      Bip01_Spine: Bone;
      Bip01_Spine1: Bone;
      Bip01_Spine2: Bone;
      m007_hipoly_81_bones: Group;
      RootNode: Object3D;
    };
    materials: "m007_body" | "m007_head";
  };
  "/assets/lesson/world/person-man-3.5d9a4775a9.glb": {
    nodes: {
      Bip01: Object3D;
      Bip01_Footsteps: Object3D;
      Bip01_Head: Bone;
      Bip01_L_Calf: Bone;
      Bip01_L_Clavicle: Bone;
      Bip01_L_Finger0: Bone;
      Bip01_L_Finger01: Bone;
      Bip01_L_Finger02: Bone;
      Bip01_L_Finger1: Bone;
      Bip01_L_Finger11: Bone;
      Bip01_L_Finger12: Bone;
      Bip01_L_Finger2: Bone;
      Bip01_L_Finger21: Bone;
      Bip01_L_Finger22: Bone;
      Bip01_L_Finger3: Bone;
      Bip01_L_Finger31: Bone;
      Bip01_L_Finger32: Bone;
      Bip01_L_Finger4: Bone;
      Bip01_L_Finger41: Bone;
      Bip01_L_Finger42: Bone;
      Bip01_L_Foot: Bone;
      Bip01_L_Forearm: Bone;
      Bip01_L_Hand: Bone;
      Bip01_L_Thigh: Bone;
      Bip01_L_Toe0: Bone;
      Bip01_L_UpperArm: Bone;
      Bip01_LCaninus: Bone;
      Bip01_LCheek: Bone;
      Bip01_LEye: Bone;
      Bip01_LEyeBlinkBottom: Bone;
      Bip01_LEyeBlinkTop: Bone;
      Bip01_LInnerEyebrow: Bone;
      Bip01_LMasseter: Bone;
      Bip01_LMouthBottom: Bone;
      Bip01_LMouthCorner: Bone;
      Bip01_LOuterEyebrow: Bone;
      Bip01_LUpperlip: Bone;
      Bip01_MBottomLip: Bone;
      Bip01_MJaw: Bone;
      Bip01_MMiddleEyebrow: Bone;
      Bip01_MNose: Bone;
      Bip01_MTongue: Bone;
      Bip01_MUpperLip: Bone;
      Bip01_Neck: Bone;
      Bip01_Pelvis: Bone;
      Bip01_R_Calf: Bone;
      Bip01_R_Clavicle: Bone;
      Bip01_R_Finger0: Bone;
      Bip01_R_Finger01: Bone;
      Bip01_R_Finger02: Bone;
      Bip01_R_Finger1: Bone;
      Bip01_R_Finger11: Bone;
      Bip01_R_Finger12: Bone;
      Bip01_R_Finger2: Bone;
      Bip01_R_Finger21: Bone;
      Bip01_R_Finger22: Bone;
      Bip01_R_Finger3: Bone;
      Bip01_R_Finger31: Bone;
      Bip01_R_Finger32: Bone;
      Bip01_R_Finger4: Bone;
      Bip01_R_Finger41: Bone;
      Bip01_R_Finger42: Bone;
      Bip01_R_Foot: Bone;
      Bip01_R_Forearm: Bone;
      Bip01_R_Hand: Bone;
      Bip01_R_Thigh: Bone;
      Bip01_R_Toe0: Bone;
      Bip01_R_UpperArm: Bone;
      Bip01_RCaninus: Bone;
      Bip01_RCheek: Bone;
      Bip01_REye: Bone;
      Bip01_REyeBlinkBottom: Bone;
      Bip01_REyeBlinkTop: Bone;
      Bip01_RInnerEyebrow: Bone;
      Bip01_RMasseter: Bone;
      Bip01_RMouthBottom: Bone;
      Bip01_RMouthCorner: Bone;
      Bip01_ROuterEyebrow: Bone;
      Bip01_RUpperlip: Bone;
      Bip01_Spine: Bone;
      Bip01_Spine1: Bone;
      Bip01_Spine2: Bone;
      m023_hipoly_81_bones: Group;
      RootNode: Object3D;
    };
    materials: "m023_body" | "m023_head";
  };
  "/assets/lesson/world/person-man.67239d44a6.glb": {
    nodes: {
      Bip01: Object3D;
      Bip01_Footsteps: Object3D;
      Bip01_Head: Bone;
      Bip01_L_Calf: Bone;
      Bip01_L_Clavicle: Bone;
      Bip01_L_Finger0: Bone;
      Bip01_L_Finger01: Bone;
      Bip01_L_Finger02: Bone;
      Bip01_L_Finger1: Bone;
      Bip01_L_Finger11: Bone;
      Bip01_L_Finger12: Bone;
      Bip01_L_Finger2: Bone;
      Bip01_L_Finger21: Bone;
      Bip01_L_Finger22: Bone;
      Bip01_L_Finger3: Bone;
      Bip01_L_Finger31: Bone;
      Bip01_L_Finger32: Bone;
      Bip01_L_Finger4: Bone;
      Bip01_L_Finger41: Bone;
      Bip01_L_Finger42: Bone;
      Bip01_L_Foot: Bone;
      Bip01_L_Forearm: Bone;
      Bip01_L_Hand: Bone;
      Bip01_L_Thigh: Bone;
      Bip01_L_Toe0: Bone;
      Bip01_L_UpperArm: Bone;
      Bip01_LCaninus: Bone;
      Bip01_LCheek: Bone;
      Bip01_LEye: Bone;
      Bip01_LEyeBlinkBottom: Bone;
      Bip01_LEyeBlinkTop: Bone;
      Bip01_LInnerEyebrow: Bone;
      Bip01_LMasseter: Bone;
      Bip01_LMouthBottom: Bone;
      Bip01_LMouthCorner: Bone;
      Bip01_LOuterEyebrow: Bone;
      Bip01_LUpperlip: Bone;
      Bip01_MBottomLip: Bone;
      Bip01_MJaw: Bone;
      Bip01_MMiddleEyebrow: Bone;
      Bip01_MNose: Bone;
      Bip01_MTongue: Bone;
      Bip01_MUpperLip: Bone;
      Bip01_Neck: Bone;
      Bip01_Pelvis: Bone;
      Bip01_R_Calf: Bone;
      Bip01_R_Clavicle: Bone;
      Bip01_R_Finger0: Bone;
      Bip01_R_Finger01: Bone;
      Bip01_R_Finger02: Bone;
      Bip01_R_Finger1: Bone;
      Bip01_R_Finger11: Bone;
      Bip01_R_Finger12: Bone;
      Bip01_R_Finger2: Bone;
      Bip01_R_Finger21: Bone;
      Bip01_R_Finger22: Bone;
      Bip01_R_Finger3: Bone;
      Bip01_R_Finger31: Bone;
      Bip01_R_Finger32: Bone;
      Bip01_R_Finger4: Bone;
      Bip01_R_Finger41: Bone;
      Bip01_R_Finger42: Bone;
      Bip01_R_Foot: Bone;
      Bip01_R_Forearm: Bone;
      Bip01_R_Hand: Bone;
      Bip01_R_Thigh: Bone;
      Bip01_R_Toe0: Bone;
      Bip01_R_UpperArm: Bone;
      Bip01_RCaninus: Bone;
      Bip01_RCheek: Bone;
      Bip01_REye: Bone;
      Bip01_REyeBlinkBottom: Bone;
      Bip01_REyeBlinkTop: Bone;
      Bip01_RInnerEyebrow: Bone;
      Bip01_RMasseter: Bone;
      Bip01_RMouthBottom: Bone;
      Bip01_RMouthCorner: Bone;
      Bip01_ROuterEyebrow: Bone;
      Bip01_RUpperlip: Bone;
      Bip01_Spine: Bone;
      Bip01_Spine1: Bone;
      Bip01_Spine2: Bone;
      m006_hipoly_81_bones_opacity: Group;
      RootNode: Object3D;
    };
    materials: "m006_body" | "m006_head" | "m006_opacity";
  };
  "/assets/lesson/world/person-woman-2.560efda09e.glb": {
    nodes: {
      Bip01: Object3D;
      Bip01_Footsteps: Object3D;
      Bip01_Head: Bone;
      Bip01_L_Calf: Bone;
      Bip01_L_Clavicle: Bone;
      Bip01_L_Finger0: Bone;
      Bip01_L_Finger01: Bone;
      Bip01_L_Finger02: Bone;
      Bip01_L_Finger1: Bone;
      Bip01_L_Finger11: Bone;
      Bip01_L_Finger12: Bone;
      Bip01_L_Finger2: Bone;
      Bip01_L_Finger21: Bone;
      Bip01_L_Finger22: Bone;
      Bip01_L_Finger3: Bone;
      Bip01_L_Finger31: Bone;
      Bip01_L_Finger32: Bone;
      Bip01_L_Finger4: Bone;
      Bip01_L_Finger41: Bone;
      Bip01_L_Finger42: Bone;
      Bip01_L_Foot: Bone;
      Bip01_L_Forearm: Bone;
      Bip01_L_Hand: Bone;
      Bip01_L_Thigh: Bone;
      Bip01_L_Toe0: Bone;
      Bip01_L_UpperArm: Bone;
      Bip01_LCaninus: Bone;
      Bip01_LCheek: Bone;
      Bip01_LEye: Bone;
      Bip01_LEyeBlinkBottom: Bone;
      Bip01_LEyeBlinkTop: Bone;
      Bip01_LInnerEyebrow: Bone;
      Bip01_LMasseter: Bone;
      Bip01_LMouthBottom: Bone;
      Bip01_LMouthCorner: Bone;
      Bip01_LOuterEyebrow: Bone;
      Bip01_LUpperlip: Bone;
      Bip01_MBottomLip: Bone;
      Bip01_MJaw: Bone;
      Bip01_MMiddleEyebrow: Bone;
      Bip01_MNose: Bone;
      Bip01_MTongue: Bone;
      Bip01_MUpperLip: Bone;
      Bip01_Neck: Bone;
      Bip01_Pelvis: Bone;
      Bip01_R_Calf: Bone;
      Bip01_R_Clavicle: Bone;
      Bip01_R_Finger0: Bone;
      Bip01_R_Finger01: Bone;
      Bip01_R_Finger02: Bone;
      Bip01_R_Finger1: Bone;
      Bip01_R_Finger11: Bone;
      Bip01_R_Finger12: Bone;
      Bip01_R_Finger2: Bone;
      Bip01_R_Finger21: Bone;
      Bip01_R_Finger22: Bone;
      Bip01_R_Finger3: Bone;
      Bip01_R_Finger31: Bone;
      Bip01_R_Finger32: Bone;
      Bip01_R_Finger4: Bone;
      Bip01_R_Finger41: Bone;
      Bip01_R_Finger42: Bone;
      Bip01_R_Foot: Bone;
      Bip01_R_Forearm: Bone;
      Bip01_R_Hand: Bone;
      Bip01_R_Thigh: Bone;
      Bip01_R_Toe0: Bone;
      Bip01_R_UpperArm: Bone;
      Bip01_RCaninus: Bone;
      Bip01_RCheek: Bone;
      Bip01_REye: Bone;
      Bip01_REyeBlinkBottom: Bone;
      Bip01_REyeBlinkTop: Bone;
      Bip01_RInnerEyebrow: Bone;
      Bip01_RMasseter: Bone;
      Bip01_RMouthBottom: Bone;
      Bip01_RMouthCorner: Bone;
      Bip01_ROuterEyebrow: Bone;
      Bip01_RUpperlip: Bone;
      Bip01_Spine: Bone;
      Bip01_Spine1: Bone;
      Bip01_Spine2: Bone;
      f011_hipoly_81_bones_opacity: Group;
      RootNode: Object3D;
    };
    materials: "f011_body" | "f011_head" | "f011_opacity";
  };
  "/assets/lesson/world/person-woman.a223e53ccb.glb": {
    nodes: {
      Bip01: Object3D;
      Bip01_Footsteps: Object3D;
      Bip01_Head: Bone;
      Bip01_L_Calf: Bone;
      Bip01_L_Clavicle: Bone;
      Bip01_L_Finger0: Bone;
      Bip01_L_Finger01: Bone;
      Bip01_L_Finger02: Bone;
      Bip01_L_Finger1: Bone;
      Bip01_L_Finger11: Bone;
      Bip01_L_Finger12: Bone;
      Bip01_L_Finger2: Bone;
      Bip01_L_Finger21: Bone;
      Bip01_L_Finger22: Bone;
      Bip01_L_Finger3: Bone;
      Bip01_L_Finger31: Bone;
      Bip01_L_Finger32: Bone;
      Bip01_L_Finger4: Bone;
      Bip01_L_Finger41: Bone;
      Bip01_L_Finger42: Bone;
      Bip01_L_Foot: Bone;
      Bip01_L_Forearm: Bone;
      Bip01_L_Hand: Bone;
      Bip01_L_Thigh: Bone;
      Bip01_L_Toe0: Bone;
      Bip01_L_UpperArm: Bone;
      Bip01_LCaninus: Bone;
      Bip01_LCheek: Bone;
      Bip01_LEye: Bone;
      Bip01_LEyeBlinkBottom: Bone;
      Bip01_LEyeBlinkTop: Bone;
      Bip01_LInnerEyebrow: Bone;
      Bip01_LMasseter: Bone;
      Bip01_LMouthBottom: Bone;
      Bip01_LMouthCorner: Bone;
      Bip01_LOuterEyebrow: Bone;
      Bip01_LUpperlip: Bone;
      Bip01_MBottomLip: Bone;
      Bip01_MJaw: Bone;
      Bip01_MMiddleEyebrow: Bone;
      Bip01_MNose: Bone;
      Bip01_MTongue: Bone;
      Bip01_MUpperLip: Bone;
      Bip01_Neck: Bone;
      Bip01_Pelvis: Bone;
      Bip01_R_Calf: Bone;
      Bip01_R_Clavicle: Bone;
      Bip01_R_Finger0: Bone;
      Bip01_R_Finger01: Bone;
      Bip01_R_Finger02: Bone;
      Bip01_R_Finger1: Bone;
      Bip01_R_Finger11: Bone;
      Bip01_R_Finger12: Bone;
      Bip01_R_Finger2: Bone;
      Bip01_R_Finger21: Bone;
      Bip01_R_Finger22: Bone;
      Bip01_R_Finger3: Bone;
      Bip01_R_Finger31: Bone;
      Bip01_R_Finger32: Bone;
      Bip01_R_Finger4: Bone;
      Bip01_R_Finger41: Bone;
      Bip01_R_Finger42: Bone;
      Bip01_R_Foot: Bone;
      Bip01_R_Forearm: Bone;
      Bip01_R_Hand: Bone;
      Bip01_R_Thigh: Bone;
      Bip01_R_Toe0: Bone;
      Bip01_R_UpperArm: Bone;
      Bip01_RCaninus: Bone;
      Bip01_RCheek: Bone;
      Bip01_REye: Bone;
      Bip01_REyeBlinkBottom: Bone;
      Bip01_REyeBlinkTop: Bone;
      Bip01_RInnerEyebrow: Bone;
      Bip01_RMasseter: Bone;
      Bip01_RMouthBottom: Bone;
      Bip01_RMouthCorner: Bone;
      Bip01_ROuterEyebrow: Bone;
      Bip01_RUpperlip: Bone;
      Bip01_Spine: Bone;
      Bip01_Spine1: Bone;
      Bip01_Spine2: Bone;
      f022_hipoly_81_bones_opacity: Group;
      RootNode: Object3D;
    };
    materials: "f022_body" | "f022_head" | "f022_opacity";
  };
  "/assets/lesson/world/prop-football.54f3a727f9.glb": {
    nodes: {
      football_deflated: Mesh;
      football_inflated: Mesh;
    };
    materials: "football";
  };
  "/assets/lesson/world/prop-shrub.a48abe1ed7.glb": {
    nodes: {
      shrub_03_a: Mesh;
      shrub_03_b: Mesh;
      shrub_03_c: Mesh;
      shrub_03_d: Mesh;
    };
    materials: "shrub_03";
  };
  "/assets/lesson/world/prop-street-lamp.4e54ff6116.glb": {
    nodes: {
      street_lamp_02: Group;
    };
    materials:
      "street_lamp_02" | "street_lamp_02_bulb" | "street_lamp_02_glass";
  };
  "/assets/lesson/world/vegetation.8c9f0b2f15.glb": {
    nodes: {
      bush: Object3D;
      "fruit-tree": Object3D;
      "hedge-cypress": Object3D;
      locust: Object3D;
      Object_102: Mesh;
      Object_103: Mesh;
      Object_117: Mesh;
      Object_118: Mesh;
      Object_120: Mesh;
      Object_121: Mesh;
      Object_138: Mesh;
      Object_139: Mesh;
      Object_147: Mesh;
      Object_148: Mesh;
      Object_156: Mesh;
      Object_157: Mesh;
      pine: Object3D;
      scrub: Object3D;
    };
    materials:
      | "bark_cedar"
      | "bark_furrowed"
      | "bark_pine"
      | "bark_smooth"
      | "leaves_juniper"
      | "leaves_round"
      | "leaves_small"
      | "needles";
  };
  "/assets/road-signs/models/A_1.glb": {
    nodes: {
      A_1: Group;
    };
    materials: "lambert11_BLACK_MAIN" | "lambert15_MAIN_WHITE";
  };
  "/assets/road-signs/models/A_1b.glb": {
    nodes: {
      sign_A1b: Group;
    };
    materials: "lambert11_BLACK_MAIN.004" | "lambert15_MAIN_WHITE.004";
  };
  "/assets/road-signs/models/A_2.glb": {
    nodes: {
      sign_A2: Group;
    };
    materials: "lambert11_BLACK_MAIN.005" | "lambert15_MAIN_WHITE.005";
  };
  "/assets/road-signs/models/A_3.glb": {
    nodes: {
      A_3: Group;
    };
    materials: "lambert11_BLACK_MAIN.006" | "lambert15_MAIN_WHITE.006";
  };
  "/assets/road-signs/models/M_1.glb": {
    nodes: {
      M_1: Object3D;
      pasted__distanceDimension1: Object3D;
      pasted__locator1: Object3D;
      pasted__locator2: Object3D;
      sign_m1: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
    };
    materials:
      | "lambert15_MAIN_WHITE.007"
      | "lambert3_WHITE"
      | "lambert5_BLUE"
      | "lambert7_Dark_Blue"
      | "lambert8_Pelican_Logo"
      | "pasted__lambert3_WHITE";
  };
  "/assets/road-signs/models/M_10.glb": {
    nodes: {
      M_10: Object3D;
      pasted__Circle_Base: Group;
      pasted__distanceDimension1: Object3D;
      pasted__locator1: Object3D;
      pasted__locator2: Object3D;
      Untitled: Object3D;
      Untitled001: Object3D;
      Untitled002: Object3D;
      Untitled003: Object3D;
      Untitled004: Object3D;
      Untitled005: Object3D;
      Untitled006: Object3D;
      Untitled007: Object3D;
      Untitled008: Object3D;
      Untitled009: Object3D;
      Untitled010: Object3D;
      Untitled011: Object3D;
      Untitled012: Object3D;
      Untitled013: Object3D;
      Untitled014: Object3D;
      Untitled015: Object3D;
    };
    materials:
      | "lambert15_MAIN_WHITE.014"
      | "lambert3_WHITE.007"
      | "lambert5_BLUE.007"
      | "lambert7_Dark_Blue.007"
      | "lambert8_Pelican_Logo.007"
      | "pasted__lambert3_WHITE.007";
  };
  "/assets/road-signs/models/M_11.glb": {
    nodes: {
      M_11: Object3D;
      pasted__Circle_Base: Group;
      pasted__distanceDimension1: Object3D;
      pasted__locator1: Object3D;
      pasted__locator2: Object3D;
      pasted__Pole_Sign_Base: Mesh;
      sign_m11: Group;
      typeMesh2_pelican1_sign2_Mandatory_signs: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
      Untitled002: Object3D;
      Untitled003: Object3D;
      Untitled004: Object3D;
      Untitled005: Object3D;
      Untitled006: Object3D;
      Untitled007: Object3D;
      Untitled008: Object3D;
      Untitled009: Object3D;
      Untitled010: Object3D;
      Untitled011: Object3D;
      Untitled012: Object3D;
      Untitled013: Object3D;
      Untitled014: Object3D;
      Untitled015: Object3D;
    };
    materials:
      | "lambert13_MAIN_RED"
      | "lambert15_MAIN_WHITE.015"
      | "lambert3_WHITE.008"
      | "lambert5_BLUE.008"
      | "lambert7_Dark_Blue.008"
      | "lambert8_Pelican_Logo.008"
      | "pasted__lambert3_WHITE.008";
  };
  "/assets/road-signs/models/M_2.glb": {
    nodes: {
      M_2: Object3D;
      pasted__distanceDimension1: Object3D;
      pasted__locator1: Object3D;
      pasted__locator2: Object3D;
      pasted__Pole_Sign_Base: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
      Untitled002: Object3D;
      Untitled003: Object3D;
    };
    materials:
      | "lambert15_MAIN_WHITE.008"
      | "lambert3_WHITE.001"
      | "lambert5_BLUE.001"
      | "lambert7_Dark_Blue.001"
      | "lambert8_Pelican_Logo.001"
      | "pasted__lambert3_WHITE.001";
  };
  "/assets/road-signs/models/M_3.glb": {
    nodes: {
      M_3: Object3D;
      pasted__distanceDimension1: Object3D;
      pasted__locator1: Object3D;
      pasted__locator2: Object3D;
      typeMesh2_pelican1_sign2_Mandatory_signs: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
      Untitled002: Object3D;
      Untitled003: Object3D;
      Untitled004: Object3D;
      Untitled005: Object3D;
    };
    materials:
      | "lambert15_MAIN_WHITE.009"
      | "lambert3_WHITE.002"
      | "lambert5_BLUE.002"
      | "lambert7_Dark_Blue.002"
      | "lambert8_Pelican_Logo.002"
      | "pasted__lambert3_WHITE.002";
  };
  "/assets/road-signs/models/M_4.glb": {
    nodes: {
      M_5: Object3D;
      pasted__Circle_Base: Group;
      pasted__distanceDimension1: Object3D;
      pasted__locator1: Object3D;
      pasted__locator2: Object3D;
      pasted__Pole_Sign_Base: Mesh;
      sign_m5: Mesh;
      typeMesh2_pelican1_sign2_Mandatory_signs: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
      Untitled002: Object3D;
      Untitled003: Object3D;
      Untitled004: Object3D;
      Untitled005: Object3D;
      Untitled006: Object3D;
      Untitled007: Object3D;
    };
    materials:
      | "lambert15_MAIN_WHITE.010"
      | "lambert3_WHITE.003"
      | "lambert5_BLUE.003"
      | "lambert7_Dark_Blue.003"
      | "lambert8_Pelican_Logo.003"
      | "pasted__lambert3_WHITE.003";
  };
  "/assets/road-signs/models/M_7.glb": {
    nodes: {
      M_7: Object3D;
      pasted__distanceDimension1: Object3D;
      pasted__locator1: Object3D;
      pasted__locator2: Object3D;
      sign_m7: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
      Untitled002: Object3D;
      Untitled003: Object3D;
      Untitled004: Object3D;
      Untitled005: Object3D;
      Untitled006: Object3D;
      Untitled007: Object3D;
      Untitled008: Object3D;
      Untitled009: Object3D;
    };
    materials:
      | "lambert15_MAIN_WHITE.011"
      | "lambert3_WHITE.004"
      | "lambert5_BLUE.004"
      | "lambert7_Dark_Blue.004"
      | "lambert8_Pelican_Logo.004"
      | "pasted__lambert3_WHITE.004";
  };
  "/assets/road-signs/models/M_8.glb": {
    nodes: {
      M_8: Object3D;
      pasted__distanceDimension1: Object3D;
      pasted__locator1: Object3D;
      pasted__locator2: Object3D;
      typeMesh2_pelican1_sign2_Mandatory_signs: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
      Untitled002: Object3D;
      Untitled003: Object3D;
      Untitled004: Object3D;
      Untitled005: Object3D;
      Untitled006: Object3D;
      Untitled007: Object3D;
      Untitled008: Object3D;
      Untitled009: Object3D;
      Untitled010: Object3D;
      Untitled011: Object3D;
    };
    materials:
      | "lambert15_MAIN_WHITE.012"
      | "lambert3_WHITE.005"
      | "lambert5_BLUE.005"
      | "lambert7_Dark_Blue.005"
      | "lambert8_Pelican_Logo.005"
      | "pasted__lambert3_WHITE.005";
  };
  "/assets/road-signs/models/M_9.glb": {
    nodes: {
      M_9: Object3D;
      pasted__distanceDimension1: Object3D;
      pasted__locator1: Object3D;
      pasted__locator2: Object3D;
      sign_m9: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
      Untitled002: Object3D;
      Untitled003: Object3D;
      Untitled004: Object3D;
      Untitled005: Object3D;
      Untitled006: Object3D;
      Untitled007: Object3D;
      Untitled008: Object3D;
      Untitled009: Object3D;
      Untitled010: Object3D;
      Untitled011: Object3D;
      Untitled012: Object3D;
      Untitled013: Object3D;
    };
    materials:
      | "lambert15_MAIN_WHITE.013"
      | "lambert3_WHITE.006"
      | "lambert5_BLUE.006"
      | "lambert7_Dark_Blue.006"
      | "lambert8_Pelican_Logo.006"
      | "pasted__lambert3_WHITE.006";
  };
  "/assets/road-signs/models/P_1.glb": {
    nodes: {
      Circle_Base: Group;
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      M_11: Object3D;
      P_1: Object3D;
      pasted__distanceDimension1: Object3D;
      pasted__locator1: Object3D;
      pasted__locator2: Object3D;
      Untitled: Object3D;
      Untitled001: Object3D;
      Untitled002: Object3D;
      Untitled003: Object3D;
      Untitled004: Object3D;
      Untitled005: Object3D;
      Untitled006: Object3D;
      Untitled007: Object3D;
      Untitled008: Object3D;
      Untitled009: Object3D;
      Untitled010: Object3D;
      Untitled011: Object3D;
      Untitled012: Object3D;
      Untitled013: Object3D;
      Untitled014: Object3D;
      Untitled015: Object3D;
      Untitled016: Object3D;
      Untitled017: Object3D;
    };
    materials:
      | "lambert13_MAIN_RED.001"
      | "lambert15_MAIN_WHITE.016"
      | "lambert3_WHITE.009"
      | "lambert4_RED"
      | "lambert7_Dark_Blue.009"
      | "lambert8_Pelican_Logo.009"
      | "pasted__lambert3_WHITE.009";
  };
  "/assets/road-signs/models/P_10.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      P_10: Object3D;
      Pole_Sign_Base: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.013"
      | "lambert13_MAIN_RED.008"
      | "lambert15_MAIN_WHITE.024"
      | "lambert3_WHITE.017"
      | "lambert4_RED.008"
      | "lambert7_Dark_Blue.017"
      | "lambert8_Pelican_Logo.017"
      | "pasted__lambert3_WHITE.017";
  };
  "/assets/road-signs/models/P_11.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      P_11: Object3D;
      typeMesh2_pelican1_sign3_prohibitory_signs: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.014"
      | "lambert13_MAIN_RED.009"
      | "lambert15_MAIN_WHITE.025"
      | "lambert3_WHITE.018"
      | "lambert4_RED.009"
      | "lambert7_Dark_Blue.018"
      | "lambert8_Pelican_Logo.018"
      | "pasted__lambert3_WHITE.018";
  };
  "/assets/road-signs/models/P_12.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      P_12: Object3D;
      Pole_Sign_Base: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.015"
      | "lambert13_MAIN_RED.010"
      | "lambert15_MAIN_WHITE.026"
      | "lambert3_WHITE.019"
      | "lambert4_RED.010"
      | "lambert7_Dark_Blue.019"
      | "lambert8_Pelican_Logo.019"
      | "pasted__lambert3_WHITE.019";
  };
  "/assets/road-signs/models/P_13.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      P_13: Object3D;
      sign_p13: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.016"
      | "lambert13_MAIN_RED.011"
      | "lambert15_MAIN_WHITE.027"
      | "lambert3_WHITE.020"
      | "lambert4_RED.011"
      | "lambert7_Dark_Blue.020"
      | "lambert8_Pelican_Logo.020"
      | "pasted__lambert3_WHITE.020";
  };
  "/assets/road-signs/models/P_14.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      P_14: Object3D;
      sign_p14: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.017"
      | "lambert15_MAIN_WHITE.028"
      | "lambert3_WHITE.021"
      | "lambert4_RED.012"
      | "lambert7_Dark_Blue.021"
      | "lambert8_Pelican_Logo.021"
      | "pasted__lambert3_WHITE.021";
  };
  "/assets/road-signs/models/P_15.glb": {
    nodes: {
      Circle_Base: Group;
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      P_15: Object3D;
      Untitled: Object3D;
      Untitled001: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.018"
      | "lambert15_MAIN_WHITE.029"
      | "lambert3_WHITE.022"
      | "lambert4_RED.013"
      | "lambert7_Dark_Blue.022"
      | "lambert8_Pelican_Logo.022"
      | "pasted__lambert3_WHITE.022";
  };
  "/assets/road-signs/models/P_16.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      P_16: Object3D;
      sign_p16: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.019"
      | "lambert15_MAIN_WHITE.030"
      | "lambert3_WHITE.023"
      | "lambert4_RED.014"
      | "lambert7_Dark_Blue.023"
      | "lambert8_Pelican_Logo.023"
      | "pasted__lambert3_WHITE.023";
  };
  "/assets/road-signs/models/P_17.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      P_17: Object3D;
      sign_p17: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.020"
      | "lambert15_MAIN_WHITE.031"
      | "lambert3_WHITE.024"
      | "lambert4_RED.015"
      | "lambert7_Dark_Blue.024"
      | "lambert8_Pelican_Logo.024"
      | "pasted__lambert3_WHITE.024";
  };
  "/assets/road-signs/models/P_18.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      P_18: Object3D;
      Pole_Sign_Base: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.021"
      | "lambert15_MAIN_WHITE.032"
      | "lambert3_WHITE.025"
      | "lambert4_RED.016"
      | "lambert7_Dark_Blue.025"
      | "lambert8_Pelican_Logo.025"
      | "pasted__lambert3_WHITE.025";
  };
  "/assets/road-signs/models/P_19.glb": {
    nodes: {
      Circle_Base: Group;
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      P_19: Object3D;
      Pole_Sign_Base: Mesh;
      sign_p19: Mesh;
      typeMesh2_pelican1_sign3_prohibitory_signs: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.022"
      | "lambert15_MAIN_WHITE.033"
      | "lambert3_WHITE.026"
      | "lambert4_RED.017"
      | "lambert7_Dark_Blue.026"
      | "lambert8_Pelican_Logo.026"
      | "pasted__lambert3_WHITE.026";
  };
  "/assets/road-signs/models/P_2.glb": {
    nodes: {
      Circle_Base: Group;
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      P_2: Object3D;
      Untitled: Object3D;
      Untitled001: Object3D;
    };
    materials:
      | "lambert15_MAIN_WHITE.017"
      | "lambert3_WHITE.010"
      | "lambert4_RED.001"
      | "lambert7_Dark_Blue.010"
      | "lambert8_Pelican_Logo.010"
      | "pasted__lambert3_WHITE.010";
  };
  "/assets/road-signs/models/P_20.glb": {
    nodes: {
      Circle_Base: Group;
      distanceDimension1: Object3D;
      distanceDimension1001: Object3D;
      locator1: Object3D;
      locator1001: Object3D;
      locator2: Object3D;
      locator2001: Object3D;
      P_19: Object3D;
      P_20: Object3D;
      Untitled: Object3D;
      Untitled001: Object3D;
      Untitled002: Object3D;
      Untitled003: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.023"
      | "lambert13_MAIN_RED.012"
      | "lambert15_MAIN_WHITE.034"
      | "lambert3_WHITE.027"
      | "lambert4_RED.018"
      | "lambert7_Dark_Blue.027"
      | "lambert8_Pelican_Logo.027"
      | "pasted__lambert3_WHITE.027";
  };
  "/assets/road-signs/models/P_21.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      P_21: Object3D;
      sign_p21: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.024"
      | "lambert13_MAIN_RED.013"
      | "lambert15_MAIN_WHITE.035"
      | "lambert3_WHITE.028"
      | "lambert4_RED.019"
      | "lambert7_Dark_Blue.028"
      | "lambert8_Pelican_Logo.028"
      | "pasted__lambert3_WHITE.028";
  };
  "/assets/road-signs/models/P_22.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      P_22: Object3D;
      Pole_Sign_Base: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.025"
      | "lambert13_MAIN_RED.014"
      | "lambert15_MAIN_WHITE.036"
      | "lambert3_WHITE.029"
      | "lambert4_RED.020"
      | "lambert7_Dark_Blue.029"
      | "lambert8_Pelican_Logo.029"
      | "pasted__lambert3_WHITE.029";
  };
  "/assets/road-signs/models/P_23.glb": {
    nodes: {
      distanceDimension1: Object3D;
      distanceDimension1001: Object3D;
      locator1: Object3D;
      locator1001: Object3D;
      locator2: Object3D;
      locator2001: Object3D;
      P_22: Object3D;
      P_23: Object3D;
      sign_p23: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
      Untitled002: Object3D;
      Untitled003: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.026"
      | "lambert13_MAIN_RED.015"
      | "lambert15_MAIN_WHITE.037"
      | "lambert3_WHITE.030"
      | "lambert4_RED.021"
      | "lambert7_Dark_Blue.030"
      | "lambert8_Pelican_Logo.030"
      | "pasted__lambert3_WHITE.030";
  };
  "/assets/road-signs/models/P_24.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      P_24: Object3D;
      sign_p24: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.027"
      | "lambert13_MAIN_RED.016"
      | "lambert15_MAIN_WHITE.038"
      | "lambert3_WHITE.031"
      | "lambert4_RED.022"
      | "lambert7_Dark_Blue.031"
      | "lambert8_Pelican_Logo.031"
      | "pasted__lambert3_WHITE.031";
  };
  "/assets/road-signs/models/P_25.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      P_25: Object3D;
      sign_p25: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.028"
      | "lambert15_MAIN_WHITE.039"
      | "lambert3_WHITE.032"
      | "lambert4_RED.023"
      | "lambert7_Dark_Blue.032"
      | "lambert8_Pelican_Logo.032"
      | "pasted__lambert3_WHITE.032";
  };
  "/assets/road-signs/models/P_26.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      P_26: Object3D;
      sign_p26: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.029"
      | "lambert13_MAIN_RED.017"
      | "lambert15_MAIN_WHITE.040"
      | "lambert3_WHITE.033"
      | "lambert4_RED.024"
      | "lambert7_Dark_Blue.033"
      | "lambert8_Pelican_Logo.033"
      | "pasted__lambert3_WHITE.033";
  };
  "/assets/road-signs/models/P_27a.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      P_27a: Object3D;
      Pole_Sign_Base: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.030"
      | "lambert15_MAIN_WHITE.041"
      | "lambert3_WHITE.034"
      | "lambert4_RED.025"
      | "lambert7_Dark_Blue.034"
      | "lambert8_Pelican_Logo.034"
      | "pasted__lambert3_WHITE.034";
  };
  "/assets/road-signs/models/P_27b.glb": {
    nodes: {
      Circle_Base: Group;
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      P_27b: Object3D;
      Untitled: Object3D;
      Untitled001: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.031"
      | "lambert15_MAIN_WHITE.042"
      | "lambert3_WHITE.035"
      | "lambert4_RED.026"
      | "lambert7_Dark_Blue.035"
      | "lambert8_Pelican_Logo.035"
      | "pasted__lambert3_WHITE.035";
  };
  "/assets/road-signs/models/P_28.glb": {
    nodes: {
      distanceDimension1: Object3D;
      distanceDimension1001: Object3D;
      locator1: Object3D;
      locator1001: Object3D;
      locator2: Object3D;
      locator2001: Object3D;
      P_27b: Object3D;
      P_28: Object3D;
      sign_p28: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
      Untitled002: Object3D;
      Untitled003: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.032"
      | "lambert13_MAIN_RED.018"
      | "lambert15_MAIN_WHITE.043"
      | "lambert3_WHITE.036"
      | "lambert4_RED.027"
      | "lambert7_Dark_Blue.036"
      | "lambert8_Pelican_Logo.036"
      | "pasted__lambert3_WHITE.036";
  };
  "/assets/road-signs/models/P_29.glb": {
    nodes: {
      P_29: Object3D;
      pasted__Circle_Base: Group;
      pasted__distanceDimension1: Object3D;
      pasted__locator1: Object3D;
      pasted__locator2: Object3D;
      Untitled: Object3D;
      Untitled001: Object3D;
    };
    materials:
      | "lambert10_bLACK"
      | "lambert11_BLACK_MAIN.033"
      | "lambert15_MAIN_WHITE.044"
      | "lambert3_WHITE.037"
      | "lambert7_Dark_Blue.037"
      | "lambert8_Pelican_Logo.037"
      | "pasted__lambert3_WHITE.037";
  };
  "/assets/road-signs/models/P_3.glb": {
    nodes: {
      distanceDimension1: Object3D;
      distanceDimension1001: Object3D;
      locator1: Object3D;
      locator1001: Object3D;
      locator2: Object3D;
      locator2001: Object3D;
      P_2: Object3D;
      P_3: Object3D;
      Pole_Sign_Base: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
      Untitled002: Object3D;
      Untitled003: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.007"
      | "lambert13_MAIN_RED.002"
      | "lambert15_MAIN_WHITE.018"
      | "lambert3_WHITE.011"
      | "lambert4_RED.002"
      | "lambert7_Dark_Blue.011"
      | "lambert8_Pelican_Logo.011"
      | "pasted__lambert3_WHITE.011";
  };
  "/assets/road-signs/models/P_30.glb": {
    nodes: {
      P_30: Object3D;
      pasted__distanceDimension1: Object3D;
      pasted__locator1: Object3D;
      pasted__locator2: Object3D;
      typeMesh2_pelican1_sign2_Mandatory_signs: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
    };
    materials:
      | "lambert10_bLACK.001"
      | "lambert11_BLACK_MAIN.034"
      | "lambert15_MAIN_WHITE.045"
      | "lambert3_WHITE.038"
      | "lambert7_Dark_Blue.038"
      | "lambert8_Pelican_Logo.038"
      | "pasted__lambert3_WHITE.038";
  };
  "/assets/road-signs/models/P_32.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      P_32: Object3D;
      Pole_Sign_Base: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
    };
    materials:
      | "lambert13_MAIN_RED.019"
      | "lambert14_MAIN_BLUE"
      | "lambert15_MAIN_WHITE.046"
      | "lambert3_WHITE.039"
      | "lambert4_RED.028"
      | "lambert7_Dark_Blue.039"
      | "lambert8_Pelican_Logo.039"
      | "pasted__lambert3_WHITE.039";
  };
  "/assets/road-signs/models/P_33.glb": {
    nodes: {
      Circle_Base: Group;
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      P_33: Object3D;
      Untitled: Object3D;
      Untitled001: Object3D;
    };
    materials:
      | "lambert13_MAIN_RED.020"
      | "lambert14_MAIN_BLUE.001"
      | "lambert15_MAIN_WHITE.047"
      | "lambert3_WHITE.040"
      | "lambert4_RED.029"
      | "lambert7_Dark_Blue.040"
      | "lambert8_Pelican_Logo.040"
      | "pasted__lambert3_WHITE.040";
  };
  "/assets/road-signs/models/P_39.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      sign_p39: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.035"
      | "lambert13_MAIN_RED.021"
      | "lambert14_MAIN_BLUE.002"
      | "lambert15_MAIN_WHITE.048";
  };
  "/assets/road-signs/models/P_4.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      P_4: Object3D;
      sign_p4: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.008"
      | "lambert13_MAIN_RED.003"
      | "lambert15_MAIN_WHITE.019"
      | "lambert3_WHITE.012"
      | "lambert4_RED.003"
      | "lambert7_Dark_Blue.012"
      | "lambert8_Pelican_Logo.012"
      | "pasted__lambert3_WHITE.012";
  };
  "/assets/road-signs/models/P_5.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      P_5: Object3D;
      Pole_Sign_Base: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.009"
      | "lambert13_MAIN_RED.004"
      | "lambert15_MAIN_WHITE.020"
      | "lambert3_WHITE.013"
      | "lambert4_RED.004"
      | "lambert7_Dark_Blue.013"
      | "lambert8_Pelican_Logo.013"
      | "pasted__lambert3_WHITE.013";
  };
  "/assets/road-signs/models/P_7.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      P_7: Object3D;
      sign_p7: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.010"
      | "lambert13_MAIN_RED.005"
      | "lambert15_MAIN_WHITE.021"
      | "lambert3_WHITE.014"
      | "lambert4_RED.005"
      | "lambert7_Dark_Blue.014"
      | "lambert8_Pelican_Logo.014"
      | "pasted__lambert3_WHITE.014";
  };
  "/assets/road-signs/models/P_8.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      P_8: Object3D;
      Pole_Sign_Base: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.011"
      | "lambert13_MAIN_RED.006"
      | "lambert15_MAIN_WHITE.022"
      | "lambert3_WHITE.015"
      | "lambert4_RED.006"
      | "lambert7_Dark_Blue.015"
      | "lambert8_Pelican_Logo.015"
      | "pasted__lambert3_WHITE.015";
  };
  "/assets/road-signs/models/P_9.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      P_9: Object3D;
      typeMesh2_pelican1_sign3_prohibitory_signs: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.012"
      | "lambert13_MAIN_RED.007"
      | "lambert15_MAIN_WHITE.023"
      | "lambert3_WHITE.016"
      | "lambert4_RED.007"
      | "lambert7_Dark_Blue.016"
      | "lambert8_Pelican_Logo.016"
      | "pasted__lambert3_WHITE.016";
  };
  "/assets/road-signs/models/R_1.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      R_1_Stop_Sign: Object3D;
      typeMesh1_STOP: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
    };
    materials:
      | "lambert15_MAIN_WHITE.049"
      | "lambert3_WHITE.041"
      | "lambert4_RED.030"
      | "lambert7_Dark_Blue.041"
      | "lambert8_Pelican_Logo.041"
      | "pasted__lambert3_WHITE.041"
      | "typeBlinn";
  };
  "/assets/road-signs/models/R_2.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      R_2: Object3D;
      Triangle_Base: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
    };
    materials:
      | "lambert15_MAIN_WHITE.050"
      | "lambert3_WHITE.042"
      | "lambert4_RED.031"
      | "lambert7_Dark_Blue.042"
      | "lambert8_Pelican_Logo.042"
      | "pasted__lambert3_WHITE.042";
  };
  "/assets/road-signs/models/W_1.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      Triangle_Base: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
      W_1: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.036"
      | "lambert15_MAIN_WHITE.051"
      | "lambert3_WHITE.043"
      | "lambert4_RED.032"
      | "lambert7_Dark_Blue.043"
      | "lambert8_Pelican_Logo.043"
      | "pasted__lambert3_WHITE.043";
  };
  "/assets/road-signs/models/W_10.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      Pole_Sign_Base: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
      W_10: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.044"
      | "lambert15_MAIN_WHITE.060"
      | "lambert3_WHITE.052"
      | "lambert4_RED.041"
      | "lambert7_Dark_Blue.051"
      | "lambert8_Pelican_Logo.051"
      | "pasted__lambert3_WHITE.051";
  };
  "/assets/road-signs/models/W_11.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      Pole_Sign_Base: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
      W_11: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.045"
      | "lambert15_MAIN_WHITE.061"
      | "lambert3_WHITE.053"
      | "lambert4_RED.042"
      | "lambert7_Dark_Blue.052"
      | "lambert8_Pelican_Logo.052"
      | "pasted__lambert3_WHITE.052";
  };
  "/assets/road-signs/models/W_12.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      Pole_Sign_Base: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
      W_12: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.046"
      | "lambert15_MAIN_WHITE.062"
      | "lambert3_WHITE.054"
      | "lambert4_RED.043"
      | "lambert7_Dark_Blue.053"
      | "lambert8_Pelican_Logo.053"
      | "pasted__lambert3_WHITE.053";
  };
  "/assets/road-signs/models/W_13.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      Pole_Sign_Base: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
      W_13a: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.047"
      | "lambert15_MAIN_WHITE.063"
      | "lambert3_WHITE.055"
      | "lambert4_RED.044"
      | "lambert7_Dark_Blue.054"
      | "lambert8_Pelican_Logo.054"
      | "pasted__lambert3_WHITE.054";
  };
  "/assets/road-signs/models/W_13a.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      Pole_Sign_Base: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
      W_13a: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.048"
      | "lambert15_MAIN_WHITE.064"
      | "lambert3_WHITE.056"
      | "lambert4_RED.045"
      | "lambert7_Dark_Blue.055"
      | "lambert8_Pelican_Logo.055"
      | "pasted__lambert3_WHITE.055";
  };
  "/assets/road-signs/models/W_13b.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      Triangle_Base: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
      W_13b: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.049"
      | "lambert15_MAIN_WHITE.065"
      | "lambert3_WHITE.057"
      | "lambert4_RED.046"
      | "lambert7_Dark_Blue.056"
      | "lambert8_Pelican_Logo.056"
      | "pasted__lambert3_WHITE.056";
  };
  "/assets/road-signs/models/W_14.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      Pole_Sign_Base: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
      W_14: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.050"
      | "lambert15_MAIN_WHITE.066"
      | "lambert3_WHITE.058"
      | "lambert4_RED.047"
      | "lambert7_Dark_Blue.057"
      | "lambert8_Pelican_Logo.057"
      | "pasted__lambert3_WHITE.057";
  };
  "/assets/road-signs/models/W_15.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      Pole_Sign_Base: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
      W_15: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.052"
      | "lambert15_MAIN_WHITE.068"
      | "lambert3_WHITE.060"
      | "lambert4_RED.049"
      | "lambert7_Dark_Blue.059"
      | "lambert8_Pelican_Logo.059"
      | "pasted__lambert3_WHITE.059";
  };
  "/assets/road-signs/models/W_16.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      Pole_Sign_Base: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
      W_16: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.053"
      | "lambert15_MAIN_WHITE.069"
      | "lambert3_WHITE.061"
      | "lambert4_RED.050"
      | "lambert7_Dark_Blue.060"
      | "lambert8_Pelican_Logo.060"
      | "pasted__lambert3_WHITE.060";
  };
  "/assets/road-signs/models/W_17.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      Pole_Sign_Base: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
      W_17: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.054"
      | "lambert15_MAIN_WHITE.070"
      | "lambert3_WHITE.062"
      | "lambert4_RED.051"
      | "lambert7_Dark_Blue.061"
      | "lambert8_Pelican_Logo.061"
      | "pasted__lambert3_WHITE.061";
  };
  "/assets/road-signs/models/W_18.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      Triangle_Base: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
      W_18: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.055"
      | "lambert15_MAIN_WHITE.071"
      | "lambert3_WHITE.063"
      | "lambert4_RED.052"
      | "lambert7_Dark_Blue.062"
      | "lambert8_Pelican_Logo.062"
      | "pasted__lambert3_WHITE.062";
  };
  "/assets/road-signs/models/W_19.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      Pole_Sign_Base: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
      W_19: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.056"
      | "lambert15_MAIN_WHITE.072"
      | "lambert3_WHITE.064"
      | "lambert4_RED.053"
      | "lambert7_Dark_Blue.063"
      | "lambert8_Pelican_Logo.063"
      | "pasted__lambert3_WHITE.063";
  };
  "/assets/road-signs/models/W_2.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      typeMesh2_pelican1_sign_Warning_signs: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
      W_2: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.037"
      | "lambert15_MAIN_WHITE.052"
      | "lambert3_WHITE.044"
      | "lambert4_RED.033"
      | "lambert7_Dark_Blue.044"
      | "lambert8_Pelican_Logo.044"
      | "pasted__lambert3_WHITE.044";
  };
  "/assets/road-signs/models/W_20.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      Pole_Sign_Base: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
      W_20: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.057"
      | "lambert15_MAIN_WHITE.073"
      | "lambert3_WHITE.065"
      | "lambert4_RED.054"
      | "lambert7_Dark_Blue.064"
      | "lambert8_Pelican_Logo.064"
      | "pasted__lambert3_WHITE.064";
  };
  "/assets/road-signs/models/W_21.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      typeMesh2_pelican1_sign_Warning_signs: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
      W_21: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.058"
      | "lambert15_MAIN_WHITE.074"
      | "lambert3_WHITE.066"
      | "lambert4_RED.055"
      | "lambert7_Dark_Blue.065"
      | "lambert8_Pelican_Logo.065"
      | "pasted__lambert3_WHITE.065";
  };
  "/assets/road-signs/models/W_22.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      sign_w22: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
      W_22: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.059"
      | "lambert15_MAIN_WHITE.075"
      | "lambert3_WHITE.067"
      | "lambert4_RED.056"
      | "lambert7_Dark_Blue.066"
      | "lambert8_Pelican_Logo.066"
      | "pasted__lambert3_WHITE.066";
  };
  "/assets/road-signs/models/W_23.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      sign_w23: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
      W_23: Object3D;
    };
    materials:
      | "lambert15_MAIN_WHITE.076"
      | "lambert16"
      | "lambert17"
      | "lambert18"
      | "lambert3_WHITE.068"
      | "lambert4_RED.057"
      | "lambert7_Dark_Blue.067"
      | "lambert8_Pelican_Logo.067"
      | "pasted__lambert3_WHITE.067";
  };
  "/assets/road-signs/models/W_24.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      Pole_Sign_Base: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
      W_24: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.060"
      | "lambert15_MAIN_WHITE.077"
      | "lambert3_WHITE.069"
      | "lambert4_RED.058"
      | "lambert7_Dark_Blue.068"
      | "lambert8_Pelican_Logo.068"
      | "pasted__lambert3_WHITE.068";
  };
  "/assets/road-signs/models/W_25.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      sign_w25: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
      W_25: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.061"
      | "lambert15_MAIN_WHITE.078"
      | "lambert3_WHITE.070"
      | "lambert4_RED.059"
      | "lambert7_Dark_Blue.069"
      | "lambert8_Pelican_Logo.069"
      | "pasted__lambert3_WHITE.069";
  };
  "/assets/road-signs/models/W_26.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      typeMesh2_pelican1_sign_Warning_signs: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
      W_26: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.062"
      | "lambert15_MAIN_WHITE.079"
      | "lambert3_WHITE.071"
      | "lambert4_RED.060"
      | "lambert7_Dark_Blue.070"
      | "lambert8_Pelican_Logo.070"
      | "pasted__lambert3_WHITE.070";
  };
  "/assets/road-signs/models/W_27.glb": {
    nodes: {
      distanceDimension1: Object3D;
      distanceDimension1001: Object3D;
      locator1: Object3D;
      locator1001: Object3D;
      locator2: Object3D;
      locator2001: Object3D;
      Pole_Sign_Base: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
      Untitled002: Object3D;
      Untitled003: Object3D;
      W_26: Object3D;
      W_27: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.063"
      | "lambert15_MAIN_WHITE.080"
      | "lambert3_WHITE.072"
      | "lambert4_RED.061"
      | "lambert7_Dark_Blue.071"
      | "lambert8_Pelican_Logo.071"
      | "pasted__lambert3_WHITE.071";
  };
  "/assets/road-signs/models/W_28a.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      Pole_Sign_Base: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
      W_28a: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.064"
      | "lambert15_MAIN_WHITE.081"
      | "lambert3_WHITE.073"
      | "lambert4_RED.062"
      | "lambert7_Dark_Blue.072"
      | "lambert8_Pelican_Logo.072"
      | "pasted__lambert3_WHITE.072";
  };
  "/assets/road-signs/models/W_28b.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      Pole_Sign_Base: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
      W_28b: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.065"
      | "lambert15_MAIN_WHITE.082"
      | "lambert3_WHITE.074"
      | "lambert4_RED.063"
      | "lambert7_Dark_Blue.073"
      | "lambert8_Pelican_Logo.073"
      | "pasted__lambert3_WHITE.073";
  };
  "/assets/road-signs/models/W_29.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      Pole_Sign_Base: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
      W_29: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.066"
      | "lambert15_MAIN_WHITE.083"
      | "lambert3_WHITE.075"
      | "lambert4_RED.064"
      | "lambert7_Dark_Blue.074"
      | "lambert8_Pelican_Logo.074"
      | "pasted__lambert3_WHITE.074";
  };
  "/assets/road-signs/models/W_3.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      sign_w3: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
      W_3: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.038"
      | "lambert15_MAIN_WHITE.053"
      | "lambert3_WHITE.045"
      | "lambert4_RED.034"
      | "lambert7_Dark_Blue.045"
      | "lambert8_Pelican_Logo.045"
      | "pasted__lambert3_WHITE.045";
  };
  "/assets/road-signs/models/W_30.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      Pole_Sign_Base: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
      W_30: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.067"
      | "lambert15_MAIN_WHITE.084"
      | "lambert3_WHITE.076"
      | "lambert4_RED.065"
      | "lambert7_Dark_Blue.075"
      | "lambert8_Pelican_Logo.075"
      | "pasted__lambert3_WHITE.075";
  };
  "/assets/road-signs/models/W_31.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      typeMesh2_pelican1_sign_Warning_signs: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
      W_31: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.068"
      | "lambert15_MAIN_WHITE.085"
      | "lambert3_WHITE.077"
      | "lambert4_RED.066"
      | "lambert7_Dark_Blue.076"
      | "lambert8_Pelican_Logo.076"
      | "pasted__lambert3_WHITE.076";
  };
  "/assets/road-signs/models/W_32.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      Pole_Sign_Base: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
      W_32: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.069"
      | "lambert15_MAIN_WHITE.086"
      | "lambert3_WHITE.078"
      | "lambert4_RED.067"
      | "lambert7_Dark_Blue.077"
      | "lambert8_Pelican_Logo.077"
      | "pasted__lambert3_WHITE.077";
  };
  "/assets/road-signs/models/W_4.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      sign_w4: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
      W_4: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.039"
      | "lambert15_MAIN_WHITE.054"
      | "lambert3_WHITE.046"
      | "lambert4_RED.035"
      | "lambert7_Dark_Blue.046"
      | "lambert8_Pelican_Logo.046"
      | "pasted__lambert3_WHITE.046";
  };
  "/assets/road-signs/models/W_5.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      Triangle_Base: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
      W_5: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.040"
      | "lambert15_MAIN_WHITE.055"
      | "lambert3_WHITE.047"
      | "lambert4_RED.036"
      | "lambert7_Dark_Blue.047"
      | "lambert8_Pelican_Logo.047"
      | "pasted__lambert3_WHITE.047";
  };
  "/assets/road-signs/models/W_6.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      sign_w6: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
      W_6: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.041"
      | "lambert15_MAIN_WHITE.056"
      | "lambert3_WHITE.048"
      | "lambert4_RED.037"
      | "lambert7_Dark_Blue.048"
      | "lambert8_Pelican_Logo.048"
      | "pasted__lambert3_WHITE.048";
  };
  "/assets/road-signs/models/W_7.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      Pole_Sign_Base: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
      W_7: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.042"
      | "lambert15_MAIN_WHITE.057"
      | "lambert3_WHITE.049"
      | "lambert4_RED.038"
      | "lambert7_Dark_Blue.049"
      | "lambert8_Pelican_Logo.049"
      | "pasted__lambert3_WHITE.049";
  };
  "/assets/road-signs/models/W_8.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      Pole_Sign_Base: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
      W_8: Object3D;
    };
    materials:
      | "lambert11_BLACK_MAIN.043"
      | "lambert15_MAIN_WHITE.058"
      | "lambert3_WHITE.050"
      | "lambert4_RED.039"
      | "lambert7_Dark_Blue.050"
      | "lambert8_Pelican_Logo.050"
      | "pasted__lambert3_WHITE.050";
  };
  "/assets/road-signs/models/W_9.glb": {
    nodes: {
      distanceDimension1: Object3D;
      locator1: Object3D;
      locator2: Object3D;
      sign_w9: Group;
      Untitled: Object3D;
      Untitled001: Object3D;
      W_9: Object3D;
    };
    materials:
      | "lambert13_MAIN_RED.022"
      | "lambert14_MAIN_BLUE.003"
      | "lambert15_MAIN_WHITE.059"
      | "lambert21"
      | "lambert3_WHITE.051"
      | "lambert4_RED.040";
  };
  "/assets/theory-drill/models/officer.db6ce83064.glb": {
    nodes: {
      Bip01: Object3D;
      Bip01_Head: Bone;
      Bip01_L_Calf: Bone;
      Bip01_L_Clavicle: Bone;
      Bip01_L_Finger0: Bone;
      Bip01_L_Finger01: Bone;
      Bip01_L_Finger02: Bone;
      Bip01_L_Finger1: Bone;
      Bip01_L_Finger11: Bone;
      Bip01_L_Finger12: Bone;
      Bip01_L_Finger2: Bone;
      Bip01_L_Finger21: Bone;
      Bip01_L_Finger22: Bone;
      Bip01_L_Finger3: Bone;
      Bip01_L_Finger31: Bone;
      Bip01_L_Finger32: Bone;
      Bip01_L_Finger4: Bone;
      Bip01_L_Finger41: Bone;
      Bip01_L_Finger42: Bone;
      Bip01_L_Foot: Bone;
      Bip01_L_Forearm: Bone;
      Bip01_L_Hand: Bone;
      Bip01_L_Thigh: Bone;
      Bip01_L_Toe0: Bone;
      Bip01_L_UpperArm: Bone;
      Bip01_LCaninus: Bone;
      Bip01_LCheek: Bone;
      Bip01_LEye: Bone;
      Bip01_LEyeBlinkBottom: Bone;
      Bip01_LEyeBlinkTop: Bone;
      Bip01_LInnerEyebrow: Bone;
      Bip01_LMasseter: Bone;
      Bip01_LMouthBottom: Bone;
      Bip01_LMouthCorner: Bone;
      Bip01_LOuterEyebrow: Bone;
      Bip01_LUpperlip: Bone;
      Bip01_MBottomLip: Bone;
      Bip01_MJaw: Bone;
      Bip01_MMiddleEyebrow: Bone;
      Bip01_MNose: Bone;
      Bip01_MTongue: Bone;
      Bip01_MUpperLip: Bone;
      Bip01_Neck: Bone;
      Bip01_Pelvis: Bone;
      Bip01_R_Calf: Bone;
      Bip01_R_Clavicle: Bone;
      Bip01_R_Finger0: Bone;
      Bip01_R_Finger01: Bone;
      Bip01_R_Finger02: Bone;
      Bip01_R_Finger1: Bone;
      Bip01_R_Finger11: Bone;
      Bip01_R_Finger12: Bone;
      Bip01_R_Finger2: Bone;
      Bip01_R_Finger21: Bone;
      Bip01_R_Finger22: Bone;
      Bip01_R_Finger3: Bone;
      Bip01_R_Finger31: Bone;
      Bip01_R_Finger32: Bone;
      Bip01_R_Finger4: Bone;
      Bip01_R_Finger41: Bone;
      Bip01_R_Finger42: Bone;
      Bip01_R_Foot: Bone;
      Bip01_R_Forearm: Bone;
      Bip01_R_Hand: Bone;
      Bip01_R_Thigh: Bone;
      Bip01_R_Toe0: Bone;
      Bip01_R_UpperArm: Bone;
      Bip01_RCaninus: Bone;
      Bip01_RCheek: Bone;
      Bip01_REye: Bone;
      Bip01_REyeBlinkBottom: Bone;
      Bip01_REyeBlinkTop: Bone;
      Bip01_RInnerEyebrow: Bone;
      Bip01_RMasseter: Bone;
      Bip01_RMouthBottom: Bone;
      Bip01_RMouthCorner: Bone;
      Bip01_ROuterEyebrow: Bone;
      Bip01_RUpperlip: Bone;
      Bip01_Spine: Bone;
      Bip01_Spine1: Bone;
      Bip01_Spine2: Bone;
      m220_hipoly_81_bones: Group;
      RootNode: Object3D;
    };
    materials: "m220_body" | "m220_equipment" | "m220_head";
  };
};
