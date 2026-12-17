"""
Build the Duel fighter in Blender and export art/fighter.glb.

Run:
  blender --background --python art/build_fighter.py

The body is box-modeled (a cage of extrusions with edge loops), then a
subdivision surface is applied. Clothes, hair, and hats are separate meshes
on the same armature. Shape keys cover the lean and broad builds.
"""

import math
import os

import bpy
import bmesh
from mathutils import Euler, Vector

ROOT = os.path.dirname(os.path.abspath(__file__))
GLB_PATH = os.path.join(ROOT, "fighter.glb")
BLEND_PATH = os.path.join(ROOT, "fighter.blend")
SHOTS = os.environ.get("DUEL_SHOTS", "/tmp/duel-shots")

# Torso cage. Character faces -Y. Feet land near z = 0.
# Medium is an athletic build: narrower than the old block, about 6.5–7 heads tall.
TORSO_CENTER = Vector((0.0, 0.0, 1.22))
TORSO_SIZE = Vector((0.36, 0.21, 0.42))


def fresh_file():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.render.fps = 24
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 720
    scene.render.film_transparent = False
    try:
        scene.view_settings.view_transform = "Standard"
    except Exception:
        pass
    return scene


def link(obj):
    bpy.context.scene.collection.objects.link(obj)
    return obj


def face_center(face):
    c = Vector()
    for v in face.verts:
        c += v.co
    return c / len(face.verts)


def new_material(name, rgba):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    node = mat.node_tree.nodes.get("Principled BSDF")
    node.inputs["Base Color"].default_value = rgba
    node.inputs["Roughness"].default_value = 0.72
    return mat


def mesh_object(name, bm, mat):
    if not bm.faces:
        bm.free()
        raise RuntimeError(f"{name} has no faces")
    bm.normal_update()
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    boundary = [e for e in bm.edges if e.is_boundary]
    multi = [e for e in bm.edges if not e.is_manifold and not e.is_boundary]
    print(f"{name}: verts {len(bm.verts)} faces {len(bm.faces)} boundary {len(boundary)} nonmanifold {len(multi)}")
    bm.free()
    obj = bpy.data.objects.new(name, me)
    link(obj)
    if mat is not None:
        obj.data.materials.append(mat)
    for poly in obj.data.polygons:
        poly.use_smooth = True
    return obj


def apply_modifier(obj, name):
    with bpy.context.temp_override(object=obj, active_object=obj, selected_objects=[obj]):
        bpy.ops.object.modifier_apply(modifier=name)


def subdivide(obj, levels=1):
    mod = obj.modifiers.new("subsurf", "SUBSURF")
    mod.levels = levels
    mod.render_levels = levels
    apply_modifier(obj, mod.name)
    for poly in obj.data.polygons:
        poly.use_smooth = True


def extrude(bm, faces, delta, scale=1.0):
    if not faces:
        raise RuntimeError("extrude called with no faces")
    delta = Vector(delta)
    direction = delta.normalized() if delta.length > 1e-6 else Vector((0, 0, 1))
    originals = list(faces)
    ret = bmesh.ops.extrude_face_region(bm, geom=originals)
    verts = [g for g in ret["geom"] if isinstance(g, bmesh.types.BMVert)]
    if delta.length > 0 and verts:
        bmesh.ops.translate(bm, verts=verts, vec=delta)
    if abs(scale - 1.0) > 1e-4 and verts:
        center = sum((v.co.copy() for v in verts), Vector()) / len(verts)
        for v in verts:
            offset = v.co - center
            along = direction * offset.dot(direction)
            perp = offset - along
            v.co = center + along + perp * scale
    # The source faces stay behind as internal walls. Drop them so the shell stays manifold.
    bmesh.ops.delete(bm, geom=originals, context="FACES")
    bm.normal_update()
    made = [g for g in ret["geom"] if isinstance(g, bmesh.types.BMFace)]
    caps = [f for f in made if f.normal.dot(direction) > 0.35]
    if not caps:
        caps = sorted(made, key=lambda f: face_center(f).dot(direction))[-len(faces):]
    center = sum((face_center(f) for f in caps), Vector()) / max(1, len(caps))
    return caps, center


def pick_faces(bm, pred):
    bm.faces.ensure_lookup_table()
    bm.normal_update()
    return [f for f in bm.faces if pred(f)]


def squash(verts, axis, factor):
    if not verts:
        return
    center = sum((v.co.copy() for v in verts), Vector()) / len(verts)
    for v in verts:
        v.co[axis] = center[axis] + (v.co[axis] - center[axis]) * factor


def cap_verts(faces):
    found = []
    seen = set()
    for f in faces:
        for v in f.verts:
            if v.index not in seen:
                seen.add(v.index)
                found.append(v)
    return found


def build_body():
    """Continuous cage: torso, arms, legs, head, nose, ears, mitten and thumb."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x = v.co.x * TORSO_SIZE.x + TORSO_CENTER.x
        v.co.y = v.co.y * TORSO_SIZE.y + TORSO_CENTER.y
        v.co.z = v.co.z * TORSO_SIZE.z + TORSO_CENTER.z
    bmesh.ops.subdivide_edges(bm, edges=list(bm.edges), cuts=2, use_grid_fill=True)
    bm.verts.ensure_lookup_table()
    bm.faces.ensure_lookup_table()

    z0 = TORSO_CENTER.z - TORSO_SIZE.z * 0.5
    z1 = TORSO_CENTER.z + TORSO_SIZE.z * 0.5
    for v in bm.verts:
        t = (v.co.z - z0) / max(0.001, z1 - z0)
        waist = math.exp(-((t - 0.38) ** 2) / 0.04)
        v.co.x *= 1.0 - 0.22 * waist
        v.co.y *= 1.0 - 0.12 * waist
        if t < 0.24:
            v.co.x *= 1.08
            v.co.y *= 1.04
        if v.co.y < 0 and t > 0.58:
            v.co.y -= 0.02 * (t - 0.5)
        # Right shoulder sits a little lower. Character right is -X.
        if v.co.x < -0.04 and t > 0.78:
            v.co.z -= 0.014
        if v.co.x > 0.06 and 0.3 < t < 0.7 and v.co.y < 0:
            v.co.y -= 0.008

    joints = {}

    def limb(faces, steps, label):
        caps = faces
        centers = []
        for delta, scale, squash_z in steps:
            caps, center = extrude(bm, caps, delta, scale)
            if squash_z is not None:
                squash(cap_verts(caps), 2, squash_z)
                bm.normal_update()
            centers.append(center)
        joints[label] = centers
        return caps

    arm_r = pick_faces(bm, lambda f: f.normal.x > 0.65 and face_center(f).z > TORSO_CENTER.z + 0.02)
    arm_l = pick_faces(bm, lambda f: f.normal.x < -0.65 and face_center(f).z > TORSO_CENTER.z + 0.02)
    print("arm faces", len(arm_r), len(arm_l))
    right = Vector((1, 0, 0))
    left = Vector((-1, 0, 0))
    # Six steps: shoulder, upper arm, elbow, forearm, wrist, hand.
    # Scales shrink the tall torso side-face down to a slim limb. Hands stay small.
    arm_steps = [
        (right * 0.045, 0.58, 0.72),
        (right * 0.30, 0.62, None),
        (right * 0.03, 1.06, None),
        (right * 0.26, 0.52, None),
        (right * 0.022, 0.78, 0.7),
        (right * 0.05, 1.08, 0.58),
    ]
    arm_steps_l = [
        (left * 0.045, 0.58, 0.72),
        (left * 0.30, 0.62, None),
        (left * 0.03, 1.06, None),
        (left * 0.26, 0.52, None),
        (left * 0.022, 0.78, 0.7),
        (left * 0.05, 1.08, 0.58),
    ]
    hand_r = limb(arm_r, arm_steps, "armR")
    hand_l = limb(arm_l, arm_steps_l, "armL")

    def add_thumb(hand_caps, outward):
        origin = sum((face_center(f) for f in hand_caps), Vector()) / len(hand_caps)
        target = (outward * 0.35 + Vector((0, -1, -0.15))).normalized()
        bm.faces.ensure_lookup_table()
        bm.normal_update()
        best = None
        best_score = -1e9
        for f in bm.faces:
            c = face_center(f)
            if (c - origin).length > 0.09:
                continue
            score = f.normal.dot(target)
            if score > best_score:
                best_score = score
                best = f
        if best is None or best_score < 0.05:
            print("thumb miss", outward.x, best_score)
            return
        caps, center = extrude(bm, [best], target * 0.036, 0.82)
        extrude(bm, caps, target * 0.03, 0.5)
        print("thumb", outward.x, "at", [round(v, 3) for v in center])

    hand_r_center = joints["armR"][-1]
    hand_l_center = joints["armL"][-1]
    add_thumb(hand_r, right)
    add_thumb(hand_l, left)

    def end_caps(origin, direction):
        bm.faces.ensure_lookup_table()
        bm.normal_update()
        direction = direction.normalized()
        found = []
        for face in bm.faces:
            center = face_center(face)
            if (center - origin).length < 0.08 and face.normal.dot(direction) > 0.65:
                found.append(face)
        return found

    # Re-pick the palm caps. Thumb extrusion invalidates the old face refs.
    # Curl the fingers toward the palm (-Y) so the hand still closes on a grip.
    fingers_r, _ = extrude(bm, end_caps(hand_r_center, right), right * 0.022 + Vector((0, -0.016, -0.012)), 0.72)
    extrude(bm, fingers_r, right * 0.014 + Vector((0, -0.014, -0.01)), 0.52)
    fingers_l, _ = extrude(bm, end_caps(hand_l_center, left), left * 0.022 + Vector((0, -0.016, -0.012)), 0.72)
    extrude(bm, fingers_l, left * 0.014 + Vector((0, -0.014, -0.01)), 0.52)

    bot = pick_faces(bm, lambda f: f.normal.z < -0.65 and face_center(f).z < TORSO_CENTER.z)
    leg_r = [f for f in bot if face_center(f).x < -0.04]
    leg_l = [f for f in bot if face_center(f).x > 0.04]
    print("leg faces", len(leg_r), len(leg_l))
    down = Vector((0, 0, -1))
    # Six steps: hip, thigh, knee, shin, ankle, boot. Thigh and shin are the extra length.
    leg_steps = [
        (down * 0.03, 0.78, None),
        (down * 0.44, 0.66, None),
        (down * 0.038, 1.08, None),
        (down * 0.40, 0.56, None),
        (down * 0.03, 0.75, None),
        (down * 0.08, 1.18, None),
    ]
    foot_r = limb(leg_r, leg_steps, "legR")
    foot_l = limb(leg_l, leg_steps, "legL")
    extrude(bm, foot_r, Vector((0, -0.06, -0.008)), 0.72)
    extrude(bm, foot_l, Vector((0, -0.06, -0.008)), 0.72)

    top = pick_faces(
        bm,
        lambda f: f.normal.z > 0.75
        and abs(face_center(f).x) < 0.18
        and abs(face_center(f).y) < 0.16
        and face_center(f).z > TORSO_CENTER.z + 0.12,
    )
    print("top faces", len(top))
    caps, c = extrude(bm, top, Vector((0, 0, 0.055)), 0.38)
    joints["neck"] = c
    caps, c = extrude(bm, caps, Vector((0, 0, 0.075)), 0.78)
    joints["head_base"] = c
    caps, c = extrude(bm, caps, Vector((0, 0, 0.056)), 1.50)
    caps, c = extrude(bm, caps, Vector((0, 0, 0.060)), 1.08)
    joints["brow"] = c
    caps, c = extrude(bm, caps, Vector((0, 0, 0.050)), 0.94)
    caps, c = extrude(bm, caps, Vector((0, 0, 0.040)), 0.68)
    caps, _ = extrude(bm, caps, Vector((0, 0, 0.022)), 0.42)
    joints["crown"] = c

    # Jaw and brow on the cage, before the nose extrusion.
    head_floor = joints["head_base"].z - 0.01
    zs = [v.co.z for v in bm.verts if v.co.z > head_floor and abs(v.co.x) < 0.16]
    z_lo, z_hi = min(zs), max(zs)
    for v in bm.verts:
        if v.co.z < z_lo:
            continue
        u = (v.co.z - z_lo) / max(0.001, z_hi - z_lo)
        if u < 0.28 and v.co.y < 0.02:
            v.co.y -= 0.045 * (1.0 - u / 0.28)
            v.co.z -= 0.01
            v.co.x *= 0.92
        if 0.42 < u < 0.62 and v.co.y < 0:
            v.co.y -= 0.03
        if v.co.y < -0.02 and 0.55 < u < 0.75:
            v.co.y -= 0.02

    bm.normal_update()
    span = max(0.001, z_hi - z_lo)
    nose_faces = pick_faces(
        bm,
        lambda f: f.normal.y < -0.45
        and abs(face_center(f).x) < 0.05
        and z_lo + span * 0.32 < face_center(f).z < z_lo + span * 0.62,
    )
    if not nose_faces:
        nose_faces = pick_faces(
            bm,
            lambda f: f.normal.y < -0.35 and abs(face_center(f).x) < 0.07 and face_center(f).z > z_lo + span * 0.25,
        )
    nose_faces = sorted(nose_faces, key=lambda f: face_center(f).y)[:2]
    print("nose faces", len(nose_faces))
    if nose_faces:
        caps, c = extrude(bm, nose_faces, Vector((0, -0.05, 0.008)), 0.75)
        extrude(bm, caps, Vector((0, -0.04, -0.01)), 0.5)
        joints["nose"] = c

    def ear(sign):
        bm.normal_update()
        faces = pick_faces(
            bm,
            lambda f, s=sign: f.normal.x * s > 0.35
            and z_lo + span * 0.28 < face_center(f).z < z_lo + span * 0.72
            and abs(face_center(f).x) < 0.22,
        )
        faces = sorted(faces, key=lambda f: -f.normal.x * sign)[:1]
        if not faces:
            print("ear miss", sign)
            return
        caps, _ = extrude(bm, faces, Vector((sign * 0.03, 0.005, 0)), 0.7)
        extrude(bm, caps, Vector((sign * 0.018, 0, 0)), 0.45)

    ear(1)
    ear(-1)

    obj = mesh_object("body", bm, None)
    return obj, joints


def split_by_height(src, zcut):
    """Overlap the cut slightly so the neck does not show a gap."""
    def take(name, pred):
        bm = bmesh.new()
        bm.from_mesh(src.data)
        doomed = [v for v in bm.verts if not pred(v.co)]
        bmesh.ops.delete(bm, geom=doomed, context="VERTS")
        return mesh_object(name, bm, None)

    head = take("head", lambda co: co.z >= zcut - 0.012 and abs(co.x) < 0.2)
    body = take("body", lambda co: not (co.z >= zcut - 0.012 and abs(co.x) < 0.2) or co.z <= zcut + 0.015)
    bpy.data.objects.remove(src, do_unlink=True)
    return body, head


def sculpt_proportions(obj):
    """Pinch the waist, flare hips and shoulders, mark elbows, knees, wrists, ankles, boots."""
    verts = obj.data.vertices
    zs = [v.co.z for v in verts]
    z0, z1 = min(zs), max(zs)
    height = max(0.001, z1 - z0)
    shoulder_z = sum(v.co.z for v in verts if 0.16 < abs(v.co.x) < 0.36 and v.co.z > z0 + height * 0.62)
    count = sum(1 for v in verts if 0.16 < abs(v.co.x) < 0.36 and v.co.z > z0 + height * 0.62)
    shoulder_z = (shoulder_z / count) if count else z0 + height * 0.75
    for v in verts:
        u = (v.co.z - z0) / height
        ax = abs(v.co.x)
        on_arm = ax > 0.22 and u > 0.55
        if not on_arm and 0.46 < u < 0.58:
            pinch = math.exp(-((u - 0.51) ** 2) / 0.0032)
            v.co.x *= 1.0 - 0.16 * pinch
            v.co.y *= 1.0 - 0.10 * pinch
        if not on_arm and 0.34 < u < 0.44:
            flare = math.exp(-((u - 0.38) ** 2) / 0.0026)
            v.co.x *= 1.0 + 0.10 * flare
            v.co.y *= 1.0 + 0.05 * flare
        if not on_arm and 0.66 < u < 0.78 and 0.10 < ax < 0.28:
            v.co.x *= 1.05
        if on_arm:
            arm_t = max(0.0, min(1.0, (ax - 0.20) / 0.55))
            if 0.30 < arm_t < 0.50:
                v.co.y *= 1.08
                v.co.z = shoulder_z + (v.co.z - shoulder_z) * 1.08
            if 0.58 < arm_t < 0.78:
                v.co.y *= 0.78
                v.co.z = shoulder_z + (v.co.z - shoulder_z) * 0.72
        if 0.18 < u < 0.30 and 0.04 < ax < 0.20:
            v.co.y -= 0.012
            v.co.x *= 1.06
        if 0.08 < u < 0.15 and 0.03 < ax < 0.18:
            v.co.x *= 0.80
            v.co.y *= 0.82
        if u < 0.09 and ax > 0.03:
            v.co.x *= 1.10
            v.co.y = v.co.y * 1.16 - 0.02
    obj.data.update()


def clean_shell(obj, fill_holes=True):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.normal_update()
    loose = [v for v in bm.verts if not v.link_faces]
    if loose:
        bmesh.ops.delete(bm, geom=loose, context="VERTS")
    # Filling every open edge spans a ngon across the chest and shades as a blotch.
    if fill_holes:
        boundary = [e for e in bm.edges if e.is_boundary]
        small = [e for e in boundary if len(e.link_loops) <= 1]
        if small and len(small) <= 16:
            bmesh.ops.holes_fill(bm, edges=small, sides=8)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(obj.data)
    bm.free()
    for poly in obj.data.polygons:
        poly.use_smooth = True


def keep_outer_shell(obj):
    """Drop the inner solidify wall so the shirt is one surface and cannot z-fight itself."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.faces.ensure_lookup_table()
    bm.normal_update()
    inner = []
    for face in bm.faces:
        center = face.calc_center_median()
        outward = Vector((center.x, center.y, 0.0))
        if outward.length < 1e-5:
            outward = Vector((0.0, -1.0, 0.0))
        else:
            outward.normalize()
        if face.normal.dot(outward) < -0.15:
            inner.append(face)
    if inner and len(inner) < len(bm.faces) * 0.75:
        bmesh.ops.delete(bm, geom=inner, context="FACES")
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(obj.data)
    bm.free()


def smooth_cloth_normals(obj, iterations=12):
    """Smooth, then snap normals to a few directions so cel bands stay flat."""
    mesh = obj.data
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm.normal_update()
    normals = {v.index: v.normal.copy() for v in bm.verts}
    for _ in range(iterations):
        nxt = {}
        for v in bm.verts:
            acc = normals[v.index].copy()
            for edge in v.link_edges:
                acc += normals[edge.other_vert(v).index]
            if acc.length < 1e-8:
                acc = Vector((0.0, -1.0, 0.0))
            nxt[v.index] = acc.normalized()
        normals = nxt
    snaps = [
        Vector((0.0, -1.0, 0.25)),
        Vector((0.0, 1.0, 0.15)),
        Vector((1.0, -0.15, 0.1)),
        Vector((-1.0, -0.15, 0.1)),
        Vector((0.55, -0.8, 0.2)),
        Vector((-0.55, -0.8, 0.2)),
        Vector((0.55, 0.75, 0.15)),
        Vector((-0.55, 0.75, 0.15)),
        Vector((0.0, -0.2, 1.0)),
        Vector((0.0, 0.2, -1.0)),
    ]
    snaps = [d.normalized() for d in snaps]
    ordered = []
    for i in range(len(mesh.vertices)):
        n = normals[i]
        ordered.append(max(snaps, key=lambda d: n.dot(d)))
    bm.free()
    try:
        mesh.use_auto_smooth = True
    except Exception:
        pass
    mesh.normals_split_custom_set_from_vertices(ordered)


def extract_shell(src, name, pred, thickness, outward=0.004):
    bm = bmesh.new()
    bm.from_mesh(src.data)
    bm.verts.ensure_lookup_table()
    bm.normal_update()
    doomed = [v for v in bm.verts if not pred(v.co)]
    bmesh.ops.delete(bm, geom=doomed, context="VERTS")
    if not bm.faces:
        bm.free()
        print("shell empty", name)
        return None
    bm.normal_update()
    for v in bm.verts:
        v.co += v.normal * outward
    obj = mesh_object(name, bm, None)
    mod = obj.modifiers.new("shell", "SOLIDIFY")
    mod.thickness = thickness
    mod.offset = 1.0
    apply_modifier(obj, mod.name)
    clean_shell(obj, fill_holes=False)
    keep_outer_shell(obj)
    smooth_cloth_normals(obj)
    return obj


def build_collar(z, rx, ry):
    """A short band at the base of the neck so the shoulder line reads. """
    bm = bmesh.new()
    segs = 16
    rings = []
    for zz, sx, sy in ((z, rx, ry), (z + 0.05, rx * 0.72, ry * 0.72)):
        ring = []
        for i in range(segs):
            a = (i / segs) * math.tau
            ring.append(bm.verts.new((math.cos(a) * sx, math.sin(a) * sy - 0.02, zz)))
        rings.append(ring)
    for i in range(segs):
        j = (i + 1) % segs
        bm.faces.new((rings[0][i], rings[0][j], rings[1][j], rings[1][i]))
    bm.normal_update()
    obj = mesh_object("collar", bm, None)
    mod = obj.modifiers.new("shell", "SOLIDIFY")
    mod.thickness = 0.014
    mod.offset = 1
    apply_modifier(obj, mod.name)
    clean_shell(obj)
    return obj


def ribbon(name, points, width, depth):
    """A row of quads through the given points. Used for the sash and scarf."""
    bm = bmesh.new()
    rings = []
    for i, p in enumerate(points):
        if i < len(points) - 1:
            tangent = (points[i + 1] - p).normalized()
        else:
            tangent = (p - points[i - 1]).normalized()
        side = tangent.cross(Vector((0, 0, 1)))
        if side.length < 1e-4:
            side = Vector((1, 0, 0))
        side.normalize()
        up = side.cross(tangent).normalized()
        ring = []
        for su in (-1, 1):
            for sv in (-1, 1):
                co = p + side * (width * 0.5 * su) + up * (depth * 0.5 * sv)
                ring.append(bm.verts.new(co))
        rings.append(ring)
    for i in range(len(rings) - 1):
        a, b = rings[i], rings[i + 1]
        bm.faces.new((a[0], a[1], b[1], b[0]))
        bm.faces.new((a[2], a[3], b[3], b[2]))
        bm.faces.new((a[0], a[2], b[2], b[0]))
        bm.faces.new((a[1], a[3], b[3], b[1]))
    a, b = rings[0], rings[-1]
    bm.faces.new((a[0], a[2], a[3], a[1]))
    bm.faces.new((b[0], b[1], b[3], b[2]))
    bm.normal_update()
    return mesh_object(name, bm, None)


def build_hat(kind, crown, radius):
    """Closed low crown and an even brim. Built from rings so the brim is not a torn cone."""
    bm = bmesh.new()
    segs = 24
    crown_h = 0.04 if kind == "cap" else 0.046
    brim_w = radius * (0.52 if kind == "cap" else 0.92)
    rx = max(0.07, radius * 0.88)
    ry = rx * 0.9
    base = crown + 0.008

    def oval(z, sx, sy, front_lift=0.0):
        ring = []
        for i in range(segs):
            a = (i / segs) * math.tau
            x = math.cos(a) * sx
            y = math.sin(a) * sy
            zz = z
            if front_lift and y < 0:
                zz += front_lift * (-y / max(sy, 0.001))
            ring.append(bm.verts.new((x, y, zz)))
        return ring

    def bridge(lower, upper):
        for i in range(segs):
            j = (i + 1) % segs
            bm.faces.new((lower[i], lower[j], upper[j], upper[i]))

    brim_sx = rx + brim_w
    brim_sy = ry + brim_w * 0.92
    brim_bot = oval(base, brim_sx, brim_sy, 0.018)
    brim_top = oval(base + 0.014, brim_sx, brim_sy, 0.026)
    crown_bot = oval(base + 0.014, rx, ry)
    crown_top = oval(base + 0.014 + crown_h, rx * 0.94, ry * 0.92)
    bridge(brim_bot, brim_top)
    bridge(brim_top, crown_bot)
    bridge(crown_bot, crown_top)
    cap = bm.verts.new((0.0, 0.0, base + 0.014 + crown_h + 0.008))
    floor = bm.verts.new((0.0, 0.0, base))
    for i in range(segs):
        j = (i + 1) % segs
        bm.faces.new((crown_top[i], crown_top[j], cap))
        bm.faces.new((brim_bot[j], brim_bot[i], floor))
    tilt = Euler((math.radians(7), math.radians(-3), 0.0), "XYZ").to_matrix()
    origin = Vector((0.0, 0.0, crown))
    for v in bm.verts:
        v.co = origin + tilt @ (v.co - origin)
    bm.normal_update()
    return mesh_object(f"hat_{kind}", bm, None)


def build_band(crown, radius, name, height):
    bm = bmesh.new()
    segs = 14
    rings = []
    for z in (crown, crown + height):
        ring = []
        for i in range(segs):
            a = (i / segs) * math.tau
            x = math.cos(a) * radius * (1.0 + (0.06 if i < 4 else 0))
            y = math.sin(a) * radius * 0.92
            ring.append(bm.verts.new((x, y - 0.01, z)))
        rings.append(ring)
    for i in range(segs):
        j = (i + 1) % segs
        bm.faces.new((rings[0][i], rings[0][j], rings[1][j], rings[1][i]))
    bm.normal_update()
    obj = mesh_object(name, bm, None)
    mod = obj.modifiers.new("shell", "SOLIDIFY")
    mod.thickness = 0.012
    mod.offset = 1
    apply_modifier(obj, mod.name)
    return obj


def hair_from_head(head, name, pred, pull=None, length=0.0):
    bm = bmesh.new()
    bm.from_mesh(head.data)
    bm.faces.ensure_lookup_table()
    bm.normal_update()
    keep = []
    for f in bm.faces:
        if pred(face_center(f), f.normal):
            keep.append(f)
    if len(keep) < 2:
        bm.free()
        print("hair empty", name)
        return None
    doomed = [f for f in list(bm.faces) if f not in set(keep)]
    bmesh.ops.delete(bm, geom=doomed, context="FACES")
    bm.normal_update()
    for v in bm.verts:
        v.co += v.normal * 0.012
        if pull is not None:
            v.co += pull
    if length > 0 and bm.faces:
        drop = [f for f in bm.faces if f.normal.y > 0.15 or f.normal.z < 0.15]
        if drop:
            caps, _ = extrude(bm, drop, Vector((0.02, 0.05, -length * 0.55)), 0.82)
            extrude(bm, caps, Vector((0.03, 0.04, -length * 0.55)), 0.7)
    obj = mesh_object(name, bm, None)
    mod = obj.modifiers.new("shell", "SOLIDIFY")
    mod.thickness = 0.016
    mod.offset = 1
    apply_modifier(obj, mod.name)
    # Solidify can bulge over the face. Cut anything that crossed onto it.
    if name.startswith("hair"):
        cut = bmesh.new()
        cut.from_mesh(obj.data)
        doomed = [v for v in cut.verts if v.co.y < -0.12]
        if doomed and len(doomed) < len(cut.verts):
            bmesh.ops.delete(cut, geom=doomed, context="VERTS")
            cut.to_mesh(obj.data)
        cut.free()
    for poly in obj.data.polygons:
        poly.use_smooth = True
    return obj


def tuft(head):
    zs = [v.co.z for v in head.data.vertices]
    top = max(zs)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        v.co.x *= 0.045
        v.co.y *= 0.04
        v.co.z *= 0.1
        v.co.z += top
    caps = [f for f in bm.faces if f.normal.z > 0.8]
    caps, _ = extrude(bm, caps, Vector((0.01, -0.01, 0.07)), 0.45)
    extrude(bm, caps, Vector((0.02, -0.015, 0.05)), 0.3)
    # A second smaller spike, off to the side.
    bmesh.ops.create_cube(bm, size=0.06)
    # create_cube adds a cube at the origin. Move the newest verts.
    fresh = [v for v in bm.verts if v.co.z < 0.2]
    for v in fresh:
        v.co.x += 0.06
        v.co.z += top + 0.02
    return mesh_object("hair_tuft", bm, None)


def knot(head, neck_z):
    chosen = [v for v in head.data.vertices if v.co.z > neck_z]
    ys = [v.co.y for v in chosen]
    zs = [v.co.z for v in chosen]
    back = max(ys)
    mid = (min(zs) + max(zs)) * 0.5
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.subdivide_edges(bm, edges=list(bm.edges), cuts=1, use_grid_fill=True)
    for v in bm.verts:
        v.co.x *= 0.09
        v.co.y *= 0.08
        v.co.z *= 0.08
        v.co.y += back + 0.02
        v.co.z += mid
    # Pull one side so the bun is not a perfect ball.
    for v in bm.verts:
        if v.co.x > 0:
            v.co.x += 0.02
            v.co.z += 0.015
    return mesh_object("hair_knot", bm, None)


def place_features(head, neck_z):
    verts = [v for v in head.data.vertices if v.co.z > neck_z - 0.02 and abs(v.co.x) < 0.28]
    xs = [v.co.x for v in verts]
    ys = [v.co.y for v in verts]
    zs = [v.co.z for v in verts]
    z0, z1 = min(zs), max(zs)
    front = min(ys)
    eye_z = z0 + (z1 - z0) * 0.58
    spread = (max(xs) - min(xs)) * 0.12
    # Sit the eyes in the face, not proud of the temples.
    eye_y = front + 0.008
    # Push a socket into the head so the eyes sit in the face.
    for v in verts:
        for sign in (1, -1):
            target = Vector((sign * spread, eye_y + 0.02, eye_z))
            if (v.co - target).length < 0.05:
                v.co.y += 0.016
                v.co.x -= sign * 0.005
    return {"eye_z": eye_z, "spread": spread, "eye_y": eye_y, "z0": z0, "z1": z1, "front": front}


def uv_sphere(name, center, scale, segments=16):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segments, v_segments=max(8, segments // 2), radius=1.0)
    for v in bm.verts:
        v.co.x = v.co.x * scale[0] + center[0]
        v.co.y = v.co.y * scale[1] + center[1]
        v.co.z = v.co.z * scale[2] + center[2]
    return mesh_object(name, bm, None)


def box_feature(name, center, scale, rot_z=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    rot = Euler((0, 0, rot_z), "XYZ").to_matrix()
    for v in bm.verts:
        v.co = Vector(center) + rot @ Vector((v.co.x * scale[0], v.co.y * scale[1], v.co.z * scale[2]))
    return mesh_object(name, bm, None)


def assign(obj, mat):
    obj.data.materials.clear()
    obj.data.materials.append(mat)


def deform_co(co, kind, z0, height, arm_z):
    """Slim and Broad stay apart, but Broad is only moderately wider than Medium."""
    x, y, z = co.x, co.y, co.z
    ax = abs(x)
    u = (z - z0) / max(0.001, height)
    on_arm = ax > 0.28 and 0.42 < u < 0.9
    if kind == "lean":
        if on_arm:
            return Vector((math.copysign(ax * 0.985, x), y * 0.82, arm_z + (z - arm_z) * 0.84))
        if u > 0.84:
            return Vector((x * 0.95, y * 0.96, z))
        if u > 0.40:
            return Vector((x * 0.80, y * 0.88, z))
        return Vector((x * 0.88, y * 0.92, z))
    if on_arm:
        return Vector((math.copysign(ax * 1.015, x), y * 1.10, arm_z + (z - arm_z) * 1.08))
    if u > 0.84:
        return Vector((x * 1.04, y * 1.03, z))
    if u > 0.40:
        return Vector((x * 1.13, y * 1.07, z))
    return Vector((x * 1.08, y * 1.05, z))


def add_shape_keys(obj, nose=False):
    basis = obj.shape_key_add(name="Basis", from_mix=False)
    lean = obj.shape_key_add(name="lean", from_mix=False)
    broad = obj.shape_key_add(name="broad", from_mix=False)
    zs = [v.co.z for v in obj.data.vertices]
    z0 = min(zs) if zs else 0.0
    height = (max(zs) - z0) if zs else 1.0
    reach = max((abs(v.co.x) for v in obj.data.vertices), default=0.0)
    arm_samples = [v.co.z for v in obj.data.vertices if abs(v.co.x) > max(0.28, reach * 0.45)]
    arm_z = (sum(arm_samples) / len(arm_samples)) if arm_samples else z0 + height * 0.7
    for i, v in enumerate(obj.data.vertices):
        lean.data[i].co = deform_co(v.co, "lean", z0, height, arm_z)
        broad.data[i].co = deform_co(v.co, "broad", z0, height, arm_z)
    if not nose:
        return
    button = obj.shape_key_add(name="nose_button", from_mix=False)
    wide = obj.shape_key_add(name="nose_broad", from_mix=False)
    ys = [v.co.y for v in obj.data.vertices]
    zs = [v.co.z for v in obj.data.vertices]
    front = min(ys)
    z0, z1 = min(zs), max(zs)
    for i, v in enumerate(obj.data.vertices):
        button.data[i].co = v.co.copy()
        wide.data[i].co = v.co.copy()
        u = (v.co.z - z0) / max(0.001, z1 - z0)
        if v.co.y < front + 0.07 and abs(v.co.x) < 0.05 and 0.28 < u < 0.62:
            button.data[i].co.y += 0.02
            button.data[i].co.x *= 0.8
            wide.data[i].co.y -= 0.012
            wide.data[i].co.x *= 1.45


def segment_distance(p, a, b):
    ab = b - a
    denom = ab.length_squared
    if denom < 1e-8:
        return (p - a).length
    t = max(0.0, min(1.0, (p - a).dot(ab) / denom))
    return (p - (a + ab * t)).length


def bind(obj, bones, rigid=None):
    world = obj.matrix_world.copy()
    obj.parent = bones
    obj.matrix_world = world
    mod = obj.modifiers.new("Armature", "ARMATURE")
    mod.object = bones
    if rigid:
        group = obj.vertex_groups.new(name=rigid)
        group.add(list(range(len(obj.data.vertices))), 1.0, "REPLACE")
        return
    segs = [(b.name, b.head_local.copy(), b.tail_local.copy()) for b in bones.data.bones]
    groups = {name: obj.vertex_groups.new(name=name) for name, _, _ in segs}
    for v in obj.data.vertices:
        scored = []
        for name, a, b in segs:
            scored.append((segment_distance(v.co, a, b), name))
        scored.sort()
        nearest, second = scored[0], scored[1]
        # Keep limbs rigid. Only blend across a joint, where two bones are almost the same distance.
        if second[0] > nearest[0] * 1.22 or nearest[0] < 0.05:
            groups[nearest[1]].add([v.index], 1.0, "REPLACE")
            continue
        weights = [1.0 / max(0.02, d) ** 4 for d, _ in (nearest, second)]
        total = sum(weights)
        for (_, name), w in zip((nearest, second), weights):
            groups[name].add([v.index], w / total, "REPLACE")


def add_bone(edit, name, head, tail, parent, roll_target):
    bone = edit.new(name)
    bone.head = head
    bone.tail = tail if (tail - head).length > 0.03 else head + Vector((0, 0.02, 0.04))
    bone.parent = parent
    bone.use_connect = False
    bone.align_roll(roll_target)
    return bone


def build_armature(joints):
    arm_data = bpy.data.armatures.new("fighter")
    arm = bpy.data.objects.new("Armature", arm_data)
    link(arm)
    bpy.context.view_layer.objects.active = arm
    with bpy.context.temp_override(active_object=arm, object=arm):
        bpy.ops.object.mode_set(mode="EDIT")
    edit = arm_data.edit_bones
    roll = Vector((0, -1, 0))

    hip_z = joints["legR"][0].z
    neck_c = joints["neck"]
    head_c = joints["head_base"]
    crown = joints["crown"]
    rib_z = hip_z + (neck_c.z - hip_z) * 0.55

    hips = add_bone(edit, "hips", Vector((0, 0, hip_z - 0.05)), Vector((0, 0, hip_z + 0.08)), None, roll)
    spine = add_bone(edit, "spine", hips.tail, Vector((0, 0, rib_z)), hips, roll)
    chest = add_bone(edit, "chest", spine.tail, neck_c + Vector((0, 0, -0.02)), spine, roll)
    neck = add_bone(edit, "neck", chest.tail, head_c, chest, roll)
    add_bone(edit, "head", neck.tail, crown + Vector((0, 0, 0.03)), neck, roll)

    def limb_bones(side, sign):
        centers = joints[f"arm{side}"]
        # centers: shoulder, upper, elbow, forearm, wrist, hand
        shoulder = add_bone(edit, f"shoulder{side}", chest.tail + Vector((sign * 0.02, 0, -0.02)), centers[0], chest, roll)
        arm = add_bone(edit, f"arm{side}", centers[0], centers[2], shoulder, roll)
        elbow = add_bone(edit, f"elbow{side}", centers[2], centers[4], arm, roll)
        hand = add_bone(edit, f"hand{side}", centers[4], centers[5] + Vector((sign * 0.028, -0.008, 0)), elbow, roll)
        return shoulder, arm, elbow, hand

    limb_bones("R", 1)
    limb_bones("L", -1)

    def leg_bones(side):
        centers = joints[f"leg{side}"]
        # Pivot on the same side as the limb. The mesh's "R" leg is not +X.
        hip = Vector((centers[0].x, centers[0].y, hips.head.z + 0.02))
        leg = add_bone(edit, f"leg{side}", hip, centers[2], hips, roll)
        knee = add_bone(edit, f"knee{side}", centers[2], centers[4], leg, roll)
        add_bone(edit, f"ankle{side}", centers[4], centers[5] + Vector((0, -0.04, -0.05)), knee, roll)

    leg_bones("R")
    leg_bones("L")

    with bpy.context.temp_override(active_object=arm, object=arm):
        bpy.ops.object.mode_set(mode="OBJECT")
    bpy.context.view_layer.update()
    for bone in arm.data.bones:
        direction = (bone.tail_local - bone.head_local).normalized()
        align = direction.dot(bone.y_axis)
        print("axis", bone.name, "align", round(align, 3), "y", [round(v, 2) for v in bone.y_axis])
        if align < 0.9:
            print("  BAD", bone.name, "dir", [round(v, 2) for v in direction])
    return arm


def bone_effects(arm, name):
    # matrix_local columns are the bone's local axes. y_axis on the Bone
    # datablock is not reliable here, so read the matrix.
    # +X rotation swings the tail toward local Z. +Z swings it toward -X.
    m = arm.data.bones[name].matrix_local.to_3x3()
    local_x = Vector(m.col[0])
    local_z = Vector(m.col[2])
    return {"x": local_z.normalized(), "z": (-local_x).normalized()}


def pick_axis(effects, target, used):
    target = target.normalized()
    best = None
    best_score = -1e9
    for axis, vec in effects.items():
        if axis in used or vec.length < 0.5:
            continue
        for sign in (1, -1):
            score = (vec * sign).dot(target)
            if score > best_score:
                best_score = score
                best = (axis, sign, score)
    return best


def build_pose_map(arm):
    mapping = {}
    plan = {
        "armR": [("down", Vector((0, 0, -1))), ("forward", Vector((0, -1, 0)))],
        "armL": [("down", Vector((0, 0, -1))), ("forward", Vector((0, -1, 0)))],
        "elbowR": [("bend", Vector((0, -1, 0)))],
        "elbowL": [("bend", Vector((0, -1, 0)))],
        "legR": [("forward", Vector((0, -1, 0))), ("out", Vector((1, 0, 0)))],
        "legL": [("forward", Vector((0, -1, 0))), ("out", Vector((-1, 0, 0)))],
        "kneeR": [("bend", Vector((0, 1, 0)))],
        "kneeL": [("bend", Vector((0, 1, 0)))],
        "ankleR": [("bend", Vector((0, -1, 0)))],
        "ankleL": [("bend", Vector((0, -1, 0)))],
        "hips": [("pitch", Vector((0, -1, 0))), ("yaw", Vector((1, 0, 0)))],
        "spine": [("pitch", Vector((0, -1, 0))), ("yaw", Vector((1, 0, 0)))],
        "chest": [("pitch", Vector((0, -1, 0))), ("yaw", Vector((1, 0, 0)))],
        "neck": [("pitch", Vector((0, -1, 0)))],
        "head": [("pitch", Vector((0, -1, 0))), ("tilt", Vector((1, 0, 0)))],
        "handR": [("bend", Vector((0, -1, 0)))],
        "handL": [("bend", Vector((0, -1, 0)))],
    }
    for name, channels in plan.items():
        if name not in arm.data.bones:
            print("missing bone", name)
            continue
        effects = bone_effects(arm, name)
        used = set()
        mapping[name] = {}
        y = arm.data.bones[name].y_axis
        head = arm.data.bones[name].head_local
        tail = arm.data.bones[name].tail_local
        print(f"{name} dir {(tail - head).normalized()} y {y}")
        for channel, target in channels:
            choice = pick_axis(effects, target, used)
            if choice is None or choice[2] < 0.25:
                print(f"  {name}.{channel} weak {choice}")
                continue
            used.add(choice[0])
            mapping[name][channel] = (choice[0], choice[1])
            print(f"  {name}.{channel} -> {choice[0]} * {choice[1]:d} ({choice[2]:.2f})")
    return mapping


def compile_pose(mapping, semantic, base=None):
    """Channels in semantic replace the base. Bones left out keep the base pose.

    A partial key used to zero every other bone, which shot the off arm out to
    the side while the gun stayed in the lowered hand.
    """
    if base:
        euler, loc = compile_pose(mapping, base)
        euler = {name: angles[:] for name, angles in euler.items()}
        loc = dict(loc)
    else:
        euler = {name: [0.0, 0.0, 0.0] for name in mapping}
        loc = {}
    if "_loc" in semantic:
        loc.update(semantic["_loc"])
    for bone, channels in semantic.items():
        if bone.startswith("_"):
            continue
        written = {}
        for channel, degrees in channels.items():
            if bone not in mapping or channel not in mapping[bone]:
                continue
            axis, sign = mapping[bone][channel]
            idx = "xyz".index(axis)
            written[idx] = written.get(idx, 0.0) + degrees * sign
        for idx, value in written.items():
            euler[bone][idx] = value
    return euler, loc


def write_action(arm, mapping, name, keys, base=None):
    action = bpy.data.actions.new(name)
    if arm.animation_data is None:
        arm.animation_data_create()
    arm.animation_data.action = action
    # Clear the pose before each action so keys start from rest.
    for pb in arm.pose.bones:
        pb.rotation_mode = "XYZ"
        pb.rotation_euler = Euler((0, 0, 0), "XYZ")
        pb.location = Vector()
    for frame, semantic in keys:
        euler, loc = compile_pose(mapping, semantic, base)
        for bone_name, angles in euler.items():
            pb = arm.pose.bones.get(bone_name)
            if pb is None:
                continue
            pb.rotation_mode = "XYZ"
            pb.rotation_euler = Euler(tuple(math.radians(v) for v in angles), "XYZ")
            pb.keyframe_insert("rotation_euler", frame=frame)
        for bone_name in mapping:
            pb = arm.pose.bones.get(bone_name)
            if pb is None:
                continue
            pb.location = Vector(loc.get(bone_name, (0.0, 0.0, 0.0)))
            pb.keyframe_insert("location", frame=frame)
    for curve in action.fcurves:
        for point in curve.keyframe_points:
            point.interpolation = "BEZIER"
            point.handle_left_type = "AUTO_CLAMPED"
            point.handle_right_type = "AUTO_CLAMPED"
    action.use_fake_user = True
    track = arm.animation_data.nla_tracks.new()
    track.name = name
    start = min(frame for frame, _ in keys)
    strip = track.strips.new(name, start, action)
    strip.name = name
    arm.animation_data.action = None
    print("action", name, "frames", start, max(frame for frame, _ in keys))
    return action


def pose_actions(arm, mapping):
    def P(**bones):
        return bones

    stand = P(
        armR={"down": 78, "forward": 10},
        armL={"down": 76, "forward": 8},
        elbowR={"bend": 22},
        elbowL={"bend": 20},
        spine={"pitch": 4},
        head={"pitch": 6, "tilt": -3},
        legR={"forward": -4},
        legL={"forward": 6},
        kneeR={"bend": 6},
        kneeL={"bend": 8},
    )
    breathe = P(
        armR={"down": 76, "forward": 12},
        armL={"down": 74, "forward": 10},
        elbowR={"bend": 20},
        elbowL={"bend": 18},
        spine={"pitch": 1},
        chest={"pitch": -3},
        head={"pitch": 2, "tilt": -1},
        legR={"forward": -2},
        legL={"forward": 4},
        kneeR={"bend": 4},
        kneeL={"bend": 6},
        _loc={"hips": (0.02, 0.0, 0.015)},
    )
    sword = P(
        armR={"down": -55, "forward": 28},
        armL={"down": 82, "forward": 16},
        elbowR={"bend": 22},
        elbowL={"bend": 36},
        spine={"pitch": 6, "yaw": -8},
        chest={"yaw": -6},
        head={"pitch": 4, "tilt": 4},
        legR={"forward": -6},
        legL={"forward": 10},
        kneeL={"bend": 12},
        kneeR={"bend": 6},
    )
    sword_breathe = P(
        armR={"down": -50, "forward": 24},
        armL={"down": 80, "forward": 14},
        elbowR={"bend": 24},
        elbowL={"bend": 32},
        spine={"pitch": 2, "yaw": -4},
        head={"pitch": 1, "tilt": 2},
        _loc={"hips": (-0.015, 0.0, 0.02)},
    )
    fists = P(
        armR={"down": 28, "forward": 62},
        armL={"down": 26, "forward": 68},
        elbowR={"bend": 78},
        elbowL={"bend": 84},
        spine={"pitch": 10, "yaw": -6},
        head={"pitch": 8, "tilt": -4},
        legR={"forward": -4},
        legL={"forward": 12},
        kneeR={"bend": 10},
        kneeL={"bend": 16},
    )
    fists_b = P(
        armR={"down": 30, "forward": 58},
        armL={"down": 24, "forward": 64},
        elbowR={"bend": 72},
        elbowL={"bend": 80},
        spine={"pitch": 6},
        chest={"pitch": -2},
        head={"pitch": 4},
        _loc={"hips": (0.02, 0.0, 0.02)},
    )

    hold = stand

    def clip(name, pairs):
        write_action(arm, mapping, name, pairs, hold)

    clip("pistol_idle", [(1, stand), (29, breathe), (58, stand)])
    clip("pistol_twitch", [
        (1, stand),
        (3, P(armR={"down": 74, "forward": 4}, elbowR={"bend": 8}, head={"pitch": 10, "tilt": 6}, spine={"yaw": 8})),
        (8, stand),
    ])
    # The gun lives in the right hand. That hand leads the aim; the other stays down.
    clip("pistol_draw", [
        (1, stand),
        (3, P(armR={"down": 36, "forward": 55}, elbowR={"bend": 18}, handR={"bend": 22}, spine={"pitch": 4}, head={"pitch": 2})),
        (6, P(armR={"down": 10, "forward": 86}, elbowR={"bend": 16}, handR={"bend": 28}, spine={"yaw": 10, "pitch": 4}, head={"pitch": -2, "tilt": -4})),
        (11, P(armR={"down": 12, "forward": 82}, elbowR={"bend": 18}, handR={"bend": 26}, spine={"yaw": 6}, head={"pitch": 0})),
    ])
    clip("pistol_foul", [
        (1, stand),
        (4, P(armR={"down": 20, "forward": 70}, elbowR={"bend": 10}, head={"pitch": -6})),
        (16, P(armR={"down": 80, "forward": -10}, head={"pitch": 16, "tilt": 8}, spine={"pitch": 12})),
    ])
    clip("pistol_hit", [
        (1, stand),
        (3, P(spine={"pitch": -18, "yaw": 16}, chest={"pitch": -10}, head={"pitch": -22, "tilt": 10}, armR={"down": 40, "forward": -10}, _loc={"hips": (0.0, 0.06, 0.0)})),
        (12, P(spine={"pitch": -6}, head={"pitch": -6}, armR={"down": 70, "forward": 4})),
    ])
    clip("pistol_ko", [
        (1, stand),
        (18, P(hips={"pitch": -78}, spine={"pitch": -16}, head={"pitch": -20}, armR={"down": 20, "forward": 10}, armL={"down": 16}, _loc={"hips": (0.0, 0.12, -0.28)})),
    ])
    clip("pistol_win", [
        (1, stand),
        (5, P(armR={"down": -78, "forward": 10}, elbowR={"bend": 8}, head={"pitch": -8}, spine={"pitch": -4}, _loc={"hips": (0.0, 0.0, 0.06)})),
        (14, P(armR={"down": -70, "forward": 14}, elbowR={"bend": 12}, head={"pitch": -4})),
    ])

    hold = sword
    clip("sword_idle", [(1, sword), (26, sword_breathe), (52, sword)])
    clip("sword_light", [
        (1, sword),
        (4, P(armR={"down": -20, "forward": -16}, elbowR={"bend": 40}, spine={"yaw": 16, "pitch": 4}, chest={"yaw": 10}, head={"tilt": -6})),
        (8, P(armR={"down": 10, "forward": 74}, elbowR={"bend": 8}, spine={"yaw": -22, "pitch": 12}, chest={"yaw": -14}, head={"tilt": 8, "pitch": 6})),
        (14, P(armR={"down": 24, "forward": 40}, elbowR={"bend": 16}, spine={"yaw": -8}, head={"tilt": 3})),
    ])
    clip("sword_heavy", [
        (1, sword),
        (6, P(armR={"down": -86, "forward": -10}, elbowR={"bend": 10}, spine={"pitch": -12, "yaw": 10}, head={"pitch": -10}, _loc={"hips": (0.0, 0.0, -0.03)})),
        (12, P(armR={"down": 18, "forward": 86}, elbowR={"bend": 6}, spine={"pitch": 22, "yaw": -18}, chest={"pitch": 10}, head={"pitch": 12})),
        (20, P(armR={"down": 30, "forward": 36}, elbowR={"bend": 20}, spine={"pitch": 6}, head={"pitch": 4})),
    ])
    guard = P(armR={"down": 18, "forward": 48}, elbowR={"bend": 46}, armL={"down": 22, "forward": 40}, elbowL={"bend": 50}, spine={"yaw": -10}, head={"tilt": 4})
    clip("sword_block", [(1, guard), (8, P(armR={"down": 16, "forward": 54}, elbowR={"bend": 40}, chest={"pitch": -3})), (16, guard)])
    clip("sword_dodge", [
        (1, sword),
        (3, P(spine={"pitch": 8}, head={"pitch": 6}, _loc={"hips": (0.0, 0.0, -0.04)})),
        (7, P(armR={"down": 20, "forward": 20}, spine={"yaw": 20, "pitch": 16}, legL={"out": 18, "forward": 10}, head={"tilt": -8}, _loc={"hips": (0.12, 0.0, -0.1)})),
        (12, sword),
    ])
    clip("sword_hit", [
        (1, sword),
        (3, P(spine={"pitch": -16, "yaw": 18}, head={"pitch": -18, "tilt": 8}, armR={"down": 10, "forward": 10}, _loc={"hips": (0.0, 0.05, 0.0)})),
        (12, sword),
    ])
    clip("sword_ko", [
        (1, sword),
        (18, P(hips={"pitch": -76}, spine={"pitch": -14}, head={"pitch": -18}, armR={"down": 30}, _loc={"hips": (0.0, 0.1, -0.28)})),
    ])
    clip("sword_win", [
        (1, sword),
        (5, P(armR={"down": -82, "forward": 8}, head={"pitch": -10}, _loc={"hips": (0.0, 0.0, 0.05)})),
        (14, P(armR={"down": -74, "forward": 16}, elbowR={"bend": 10}, head={"pitch": -4})),
    ])

    hold = fists
    clip("fist_idle", [(1, fists), (22, fists_b), (44, fists)])
    clip("fist_light", [
        (1, fists),
        (3, P(armR={"down": 36, "forward": 30}, elbowR={"bend": 100}, spine={"yaw": 10}, head={"tilt": -4})),
        (6, P(armR={"down": 12, "forward": 92}, elbowR={"bend": 12}, spine={"yaw": -16, "pitch": 12}, chest={"yaw": -8}, head={"pitch": 4})),
        (10, fists),
    ])
    clip("fist_heavy", [
        (1, fists),
        (4, P(legR={"forward": -18}, kneeR={"bend": 40}, spine={"pitch": -6}, armR={"down": 40, "forward": 30})),
        (8, P(legR={"forward": 78}, kneeR={"bend": 18}, ankleR={"bend": 12}, hips={"pitch": -8}, spine={"pitch": 8}, armR={"down": 50, "forward": 20}, armL={"down": 36, "forward": 40})),
        (16, fists),
    ])
    fist_guard = P(armR={"down": 22, "forward": 70}, elbowR={"bend": 90}, armL={"down": 18, "forward": 74}, elbowL={"bend": 96}, head={"pitch": 10, "tilt": -6})
    clip("fist_block", [(1, fist_guard), (7, P(armR={"down": 20, "forward": 76}, elbowR={"bend": 84}, chest={"pitch": -2})), (14, fist_guard)])
    clip("fist_dodge", [
        (1, fists),
        (3, P(spine={"pitch": 10}, _loc={"hips": (0.0, 0.0, -0.05)})),
        (6, P(spine={"yaw": 22, "pitch": 14}, head={"tilt": -10}, legL={"out": 16}, _loc={"hips": (-0.1, 0.0, -0.08)})),
        (10, fists),
    ])
    clip("fist_hit", [
        (1, fists),
        (3, P(spine={"pitch": -14, "yaw": 14}, head={"pitch": -20}, armR={"down": 40, "forward": 20}, _loc={"hips": (0.0, 0.04, 0.0)})),
        (10, fists),
    ])
    clip("fist_ko", [
        (1, fists),
        (16, P(hips={"pitch": -74}, head={"pitch": -16}, armR={"down": 24}, armL={"down": 20}, _loc={"hips": (0.0, 0.08, -0.26)})),
    ])
    clip("fist_win", [
        (1, fists),
        (5, P(armR={"down": -70, "forward": 16}, elbowR={"bend": 20}, head={"pitch": -8}, _loc={"hips": (0.0, 0.0, 0.06)})),
        (14, P(armR={"down": -62, "forward": 20}, elbowR={"bend": 16}, head={"pitch": -4})),
    ])

    step_a = P(armR={"down": 62, "forward": 18}, armL={"down": 70, "forward": -6}, elbowR={"bend": 22}, elbowL={"bend": 12}, legR={"forward": 28}, legL={"forward": -22}, kneeR={"bend": 22}, kneeL={"bend": 8}, spine={"yaw": -6}, _loc={"hips": (0.0, 0.0, 0.03)})
    step_b = P(armR={"down": 72, "forward": -4}, armL={"down": 60, "forward": 16}, elbowR={"bend": 10}, elbowL={"bend": 20}, legR={"forward": -22}, legL={"forward": 28}, kneeR={"bend": 8}, kneeL={"bend": 22}, spine={"yaw": 6}, _loc={"hips": (0.0, 0.0, 0.01)})
    hold = stand
    clip("walk", [(1, step_a), (7, P(legR={"forward": 8}, legL={"forward": 4}, _loc={"hips": (0.0, 0.0, 0.045)})), (13, step_b), (24, step_a)])


def studio(scene, target):
    world = bpy.data.worlds.new("studio")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (0.78, 0.76, 0.74, 1)
    bg.inputs["Strength"].default_value = 0.55
    sun_data = bpy.data.lights.new("sun", "SUN")
    sun_data.energy = 3.2
    sun = bpy.data.objects.new("sun", sun_data)
    sun.rotation_euler = (math.radians(52), math.radians(12), math.radians(28))
    link(sun)
    fill_data = bpy.data.lights.new("fill", "SUN")
    fill_data.energy = 1.1
    fill = bpy.data.objects.new("fill", fill_data)
    fill.rotation_euler = (math.radians(70), 0, math.radians(-140))
    link(fill)
    ground = bpy.data.objects.new("ground", bpy.data.meshes.new("ground"))
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        v.co.x *= 4
        v.co.y *= 4
        v.co.z *= 0.02
        v.co.z -= 0.02
    bm.to_mesh(ground.data)
    bm.free()
    link(ground)
    mat = new_material("Ground", (0.62, 0.6, 0.58, 1))
    ground.data.materials.append(mat)
    cam_data = bpy.data.cameras.new("cam")
    cam_data.lens = 38
    cam = bpy.data.objects.new("cam", cam_data)
    link(cam)
    scene.camera = cam
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 16
    scene.cycles.use_denoising = False
    try:
        scene.cycles.device = "CPU"
    except Exception:
        pass
    return cam, target


def frame_camera(cam, look, distance, azimuth, height):
    look = Vector(look)
    az = math.radians(azimuth)
    pos = look + Vector((math.sin(az) * distance, -math.cos(az) * distance, height))
    cam.location = pos
    direction = look - pos
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def render_views(scene, cam, look):
    os.makedirs(SHOTS, exist_ok=True)
    views = [("front", 0), ("three", 36)] if os.environ.get("DUEL_FAST") else [("front", 0), ("three", 36), ("side", 88)]
    paths = []
    for label, az in views:
        frame_camera(cam, look, 4.8, az, 0.15)
        path = os.path.join(SHOTS, f"turn_{label}.png")
        scene.render.filepath = path
        bpy.ops.render.render(write_still=True)
        paths.append(path)
        print("rendered", path)
    return paths


def report_proportions(body, joints):
    verts = list(body.data.vertices)
    zs = [v.co.z for v in verts]
    height = max(zs) - min(zs)
    skull_floor = joints["head_base"].z - 0.04
    skull = [v for v in verts if v.co.z > skull_floor and abs(v.co.x) < 0.18]
    crown = max(v.co.z for v in skull)
    front = [v.co.z for v in skull if v.co.y < -0.01]
    chin = min(front) if front else skull_floor
    head_h = max(0.001, crown - chin)
    hip_z = joints["legR"][0].z
    neck_z = joints["neck"].z
    shoulders = [abs(v.co.x) for v in verts if neck_z - 0.08 < v.co.z < neck_z + 0.02 and abs(v.co.x) < 0.28]
    waist_z = hip_z + (neck_z - hip_z) * 0.32
    waist = [abs(v.co.x) for v in verts if abs(v.co.z - waist_z) < 0.04 and abs(v.co.x) < 0.28]
    wrist = joints["armR"][4]
    hand = joints["armR"][5]
    print(
        f"PROPORTIONS height {height:.3f} head {head_h:.3f} heads {height / head_h:.2f} "
        f"shoulder {max(shoulders) * 2 if shoulders else 0:.3f} "
        f"waist {max(waist) * 2 if waist else 0:.3f} "
        f"hand_reach {hand.x - wrist.x:.3f}"
    )


def export_glb(arm, objects):
    bpy.ops.object.select_all(action="DESELECT")
    arm.select_set(True)
    for obj in objects:
        if obj is not None:
            obj.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.export_scene.gltf(
        filepath=GLB_PATH,
        export_format="GLB",
        use_selection=True,
        export_animations=True,
        export_nla_strips=True,
        export_morph=True,
        export_skins=True,
        export_yup=True,
        export_apply=False,
        export_materials="EXPORT",
    )
    print("exported", GLB_PATH, os.path.getsize(GLB_PATH))


def main():
    scene = fresh_file()
    mats = {
        "Skin": new_material("Skin", (0.55, 0.32, 0.18, 1)),
        "Cloth": new_material("Cloth", (0.62, 0.22, 0.1, 1)),
        "Trim": new_material("Trim", (0.9, 0.84, 0.7, 1)),
        "Boot": new_material("Boot", (0.08, 0.07, 0.06, 1)),
        "Hair": new_material("Hair", (0.06, 0.05, 0.045, 1)),
        "Paper": new_material("Paper", (0.95, 0.9, 0.78, 1)),
        "Ink": new_material("Ink", (0.07, 0.06, 0.05, 1)),
        "Eye": new_material("Eye", (0.08, 0.16, 0.14, 1)),
    }
    cage, joints = build_body()
    zs = [v.co.z for v in cage.data.vertices]
    print("cage z", min(zs), max(zs), "verts", len(cage.data.vertices))
    # Drop the soles onto the ground.
    lift = -min(zs)
    for v in cage.data.vertices:
        v.co.z += lift
    for key, value in list(joints.items()):
        if isinstance(value, Vector):
            value.z += lift
            joints[key] = value
        else:
            joints[key] = [Vector((c.x, c.y, c.z + lift)) for c in value]
    sculpt_proportions(cage)
    subdivide(cage, 1)
    cage.name = "body"
    print("after subsurf", len(cage.data.vertices))
    body = cage
    neck_z = joints["head_base"].z
    face_z = joints.get("neck", neck_z)
    if isinstance(face_z, Vector):
        face_z = face_z.z - 0.08
    else:
        face_z = neck_z - 0.12
    print("neck", neck_z, "face_z", face_z)
    face_mat = bpy.data.materials.get("Face")
    if face_mat is None:
        face_mat = new_material("Face", (0.62, 0.38, 0.24, 1))
    body.data.materials.append(bpy.data.materials["Skin"] if "Skin" in bpy.data.materials else face_mat)
    if face_mat.name not in [m.name for m in body.data.materials]:
        body.data.materials.append(face_mat)
    face_index = body.data.materials.find(face_mat.name)
    for poly in body.data.polygons:
        c = poly.center
        poly.material_index = face_index if c.z > face_z and abs(c.x) < 0.16 else 0
    info = place_features(body, neck_z)
    report_proportions(body, joints)

    hip_z = joints["legR"][0].z
    thigh_z = joints["legR"][1].z
    knee_z = joints["legR"][2].z
    ankle_z = joints["legR"][4].z
    neck_joint = joints["neck"].z
    elbow_x = abs(joints["armR"][2].x)
    wrist_x = abs(joints["armR"][4].x)
    sleeve_end = elbow_x + (wrist_x - elbow_x) * 0.55
    torso_half = max(0.16, abs(joints["armR"][0].x) * 0.85)
    # The shirt tucks well below the belt. Pants climb over that hem and
    # continue down inside the boot shaft, so skin cannot show at either join.
    waist_z = hip_z + 0.12
    shirt_hem = hip_z - 0.04
    boot_top = ankle_z + 0.16
    pant_hem = ankle_z - 0.02

    def cloth_pred(co, arms=True, legs=False, shorts=False, wraps=False):
        ax = abs(co.x)
        if wraps:
            return pant_hem < co.z < knee_z + 0.04 and 0.015 < ax < 0.34
        if shorts:
            return (knee_z + thigh_z) * 0.5 < co.z < waist_z + 0.1 and ax < 0.34
        if legs:
            return pant_hem < co.z < waist_z + 0.1 and 0.015 < ax < 0.34
        # Overlap the sleeve and the chest so the armpit and the front placket stay closed.
        on_torso = shirt_hem < co.z < neck_joint + 0.02 and ax < 0.46
        on_arm = arms and hip_z - 0.06 < co.z < neck_joint + 0.12 and 0.08 < ax < sleeve_end + 0.04
        return on_torso or on_arm

    tunic = extract_shell(body, "top_tunic", lambda co: cloth_pred(co, True, False), 0.012, outward=0.012)
    vest = extract_shell(body, "top_vest", lambda co: cloth_pred(co, False, False), 0.012, outward=0.012)
    jacket = extract_shell(body, "top_jacket", lambda co: cloth_pred(co, True, False), 0.012, outward=0.012)
    trousers = extract_shell(body, "legs_trousers", lambda co: cloth_pred(co, False, True), 0.009, outward=0.006)
    shorts = extract_shell(body, "legs_shorts", lambda co: cloth_pred(co, False, False, True), 0.009, outward=0.006)
    wraps = extract_shell(
        body,
        "legs_wraps",
        lambda co: pant_hem < co.z < knee_z + 0.02 and 0.015 < abs(co.x) < 0.34,
        0.009,
        outward=0.007,
    )
    boots = extract_shell(
        body,
        "boots",
        lambda co: co.z < boot_top and 0.015 < abs(co.x) < 0.34,
        0.012,
        outward=0.014,
    )
    neck_rx = max(
        (abs(v.co.x) for v in body.data.vertices if abs(v.co.z - neck_joint) < 0.04 and abs(v.co.x) < 0.2),
        default=0.07,
    )
    collar = build_collar(neck_joint - 0.01, max(0.09, neck_rx * 1.45), max(0.07, neck_rx * 1.15))

    # Close the front placket. The chest bulge otherwise shows through as a light slit.
    for shirt in (tunic, vest, jacket):
        if shirt is None:
            continue
        for v in shirt.data.vertices:
            if v.co.y < -0.01 and abs(v.co.x) < 0.22 and shirt_hem < v.co.z < neck_joint:
                v.co.y -= 0.016
        smooth_cloth_normals(shirt)
    # A rolled cuff, not a torn sleeve: thicken the left forearm and drop the right hem a little.
    if jacket:
        elbow_z = joints["armL"][2].z
        for v in jacket.data.vertices:
            if v.co.x > sleeve_end * 0.72 and elbow_z - 0.06 < v.co.z < elbow_z + 0.08:
                v.co.y *= 1.08

    z0, z1 = info["z0"], info["z1"]
    front = info["front"]

    def hair_region(style):
        def pred(c, n, style=style):
            # Head only. An upward normal also matches the tops of the arms,
            # and those faces become a long black streak in the idle pose.
            if c.z < neck_z - 0.01 or abs(c.x) > 0.16:
                return False
            u = (c.z - z0) / max(0.001, z1 - z0)
            # The face is the -Y side. Keep every hair style off it.
            if c.y < front + 0.06:
                return False
            if style == "crop":
                return u > 0.62 or n.z > 0.45
            if style == "sweep":
                return u > 0.55 or c.x > 0.02
            if style == "long":
                return u > 0.45 or c.y > front + 0.1
            return False
        return pred

    hair_crop = hair_from_head(body, "hair_crop", hair_region("crop"))
    hair_sweep = hair_from_head(body, "hair_sweep", hair_region("sweep"), pull=Vector((0.05, -0.02, 0.02)))
    hair_long = hair_from_head(body, "hair_long", hair_region("long"), pull=Vector((0.03, 0.03, 0)), length=0.34)
    hair_knot = knot(body, neck_z)
    hair_tuft = tuft(body)

    crown = z1 - 0.02
    head_xs = [v.co.x for v in body.data.vertices if v.co.z > neck_z]
    radius = max(0.12, (max(head_xs) - min(head_xs)) * 0.48)
    hat_cap = build_hat("cap", crown, radius)
    hat_wide = build_hat("wide", crown + 0.02, radius)
    hat_band = build_band(z0 + (z1 - z0) * 0.78, radius * 0.92, "hat_band", 0.045)
    hat_wrap = build_band(z0 + (z1 - z0) * 0.74, radius * 0.98, "hat_wrap", 0.09)

    front_ys = [v.co.y for v in body.data.vertices if abs(v.co.x) < 0.06 and hip_z + 0.05 < v.co.z < neck_joint]
    front_y = (min(front_ys) - 0.02) if front_ys else -0.12
    chest_top = neck_joint - 0.06
    sash = ribbon("top_sash", [
        Vector((0.11, front_y, chest_top)),
        Vector((0.02, front_y - 0.02, (chest_top + hip_z) * 0.5)),
        Vector((-0.07, front_y, hip_z + 0.14)),
        Vector((-0.11, front_y + 0.01, hip_z + 0.03)),
    ], 0.075, 0.02)
    scarf = ribbon("acc_scarf", [
        Vector((0.02, front_y + 0.02, neck_joint + 0.03)),
        Vector((0.06, front_y, neck_joint - 0.04)),
        Vector((0.1, front_y + 0.02, hip_z + 0.22)),
        Vector((0.13, front_y + 0.06, hip_z + 0.06)),
    ], 0.048, 0.016)
    belt_z = waist_z - 0.01
    waist_x = max((abs(v.co.x) for v in body.data.vertices if abs(v.co.z - belt_z) < 0.035 and abs(v.co.x) < 0.28), default=0.14)
    waist_y = max((abs(v.co.y) for v in body.data.vertices if abs(v.co.z - belt_z) < 0.035 and abs(v.co.x) < 0.22), default=0.1)
    belt = ribbon("acc_belt", [
        Vector((math.cos(a) * (waist_x + 0.012), math.sin(a) * (waist_y + 0.01), belt_z))
        for a in [i * math.tau / 12 for i in range(13)]
    ], 0.012, 0.028)
    waistband = ribbon("waistband", [
        Vector((math.cos(a) * (waist_x + 0.008), math.sin(a) * (waist_y + 0.006), belt_z))
        for a in [i * math.tau / 12 for i in range(13)]
    ], 0.01, 0.022)
    # Arm wraps, character left forearm.
    elbow_l = joints["armL"][2]
    wrist_l = joints["armL"][4]
    arm_wrap = ribbon("acc_wraps", [
        elbow_l.lerp(wrist_l, 0.28),
        elbow_l.lerp(wrist_l, 0.48),
        elbow_l.lerp(wrist_l, 0.68),
    ], 0.036, 0.014)
    earring = uv_sphere("acc_earring", (radius * 0.95, 0.0, z0 + (z1 - z0) * 0.42), (0.012, 0.012, 0.018), 10)

    eye_z, spread, eye_y = info["eye_z"], info["spread"], info["eye_y"]
    eyes = []
    for sign, tag in ((1, "L"), (-1, "R")):
        center = (sign * spread, eye_y, eye_z)
        eyes.append(uv_sphere(f"eyeWhite{tag}", (center[0], center[1] - 0.004, center[2]), (0.016, 0.01, 0.014), 12))
        eyes.append(uv_sphere(f"pupil{tag}", (center[0], center[1] - 0.012, center[2]), (0.008, 0.006, 0.008), 10))
        eyes.append(box_feature(
            f"brow{tag}",
            (center[0], center[1] - 0.004, center[2] + 0.032),
            (0.042, 0.01, 0.01),
            rot_z=-sign * 0.12,
        ))
    mouth = box_feature("mouth", (0.006, eye_y - 0.006, z0 + (z1 - z0) * 0.32), (0.042, 0.008, 0.008), rot_z=0.08)

    # A few buttons, offset so the placket is not centered.
    buttons = []
    for i, t in enumerate((0.78, 0.62, 0.46)):
        buttons.append(uv_sphere(
            f"buttons_{i}",
            (-0.028, front_y - 0.012, hip_z + (neck_joint - hip_z) * t),
            (0.012, 0.008, 0.012),
            8,
        ))

    parts = {
        "body": body, "boots": boots, "collar": collar,
        "top_tunic": tunic, "top_vest": vest, "top_jacket": jacket, "top_sash": sash,
        "legs_trousers": trousers, "legs_shorts": shorts, "legs_wraps": wraps,
        "hair_crop": hair_crop, "hair_sweep": hair_sweep, "hair_long": hair_long,
        "hair_knot": hair_knot, "hair_tuft": hair_tuft,
        "hat_cap": hat_cap, "hat_wide": hat_wide, "hat_band": hat_band, "hat_wrap": hat_wrap,
        "acc_scarf": scarf, "acc_belt": belt, "waistband": waistband, "acc_wraps": arm_wrap, "acc_earring": earring,
        "mouth": mouth,
    }
    for obj in eyes:
        parts[obj.name] = obj
    for obj in buttons:
        parts[obj.name] = obj

    for name, mat_name in (
        ("boots", "Boot"), ("collar", "Cloth"),
        ("top_tunic", "Cloth"), ("top_vest", "Cloth"), ("top_jacket", "Cloth"), ("top_sash", "Trim"),
        ("legs_trousers", "Cloth"), ("legs_shorts", "Cloth"), ("legs_wraps", "Trim"),
        ("hair_crop", "Hair"), ("hair_sweep", "Hair"), ("hair_long", "Hair"),
        ("hair_knot", "Hair"), ("hair_tuft", "Hair"),
        ("hat_cap", "Cloth"), ("hat_wide", "Cloth"), ("hat_band", "Trim"), ("hat_wrap", "Trim"),
        ("acc_scarf", "Trim"), ("acc_belt", "Ink"), ("waistband", "Ink"), ("acc_wraps", "Trim"), ("acc_earring", "Trim"),
        ("mouth", "Ink"),
    ):
        if parts.get(name):
            assign(parts[name], mats[mat_name])
    for obj in eyes:
        if obj.name.startswith("eye"):
            assign(obj, mats["Paper"])
        elif obj.name.startswith("pupil"):
            assign(obj, mats["Ink"])
        else:
            assign(obj, mats["Ink"])
    for obj in buttons:
        assign(obj, mats["Trim"])

    skinned = [
        body, boots, collar, tunic, vest, jacket, sash, trousers, shorts, wraps,
        hair_crop, hair_sweep, hair_long, hair_knot, hair_tuft,
        hat_cap, hat_wide, hat_band, hat_wrap, scarf, belt, waistband, arm_wrap, earring, mouth, *eyes, *buttons,
    ]
    for obj in skinned:
        if obj is None:
            continue
        add_shape_keys(obj, nose=(obj == body))

    arm = build_armature(joints)
    # Confirm bone axes before binding. matrix y should follow the bone.
    for bone in arm.data.bones:
        direction = (bone.tail_local - bone.head_local).normalized()
        print("bone", bone.name, "len", (bone.tail_local - bone.head_local).length, "align", round(direction.dot(bone.y_axis), 3))

    rigid_head = {
        "hair_crop", "hair_sweep", "hair_long", "hair_knot", "hair_tuft",
        "hat_cap", "hat_wide", "hat_band", "hat_wrap",
        "acc_earring", "mouth",
    }
    for obj in eyes:
        rigid_head.add(obj.name)
    for obj in skinned:
        if obj is None:
            continue
        rigid = "head" if obj.name in rigid_head or obj.name.startswith("brow") or obj.name.startswith("eye") or obj.name.startswith("pupil") else ("chest" if obj.name == "collar" else None)
        bind(obj, arm, rigid)

    mapping = build_pose_map(arm)
    with bpy.context.temp_override(active_object=arm, object=arm):
        bpy.ops.object.mode_set(mode="POSE")
    pose_actions(arm, mapping)
    with bpy.context.temp_override(active_object=arm, object=arm):
        bpy.ops.object.mode_set(mode="OBJECT")

    # Rest pose for the turnaround. Mute strips so they do not pose the mesh.
    for track in arm.animation_data.nla_tracks:
        track.mute = True
    arm.data.pose_position = "REST"
    scene.frame_set(1)
    bpy.context.view_layer.update()
    if os.environ.get("DUEL_SKIP_RENDER"):
        for obj in skinned:
            if obj is not None:
                obj.hide_render = False
                obj.hide_set(False)
        for track in arm.animation_data.nla_tracks:
            track.mute = False
        arm.data.pose_position = "POSE"
        export_names = [obj for obj in skinned if obj is not None]
        export_glb(arm, export_names)
        bpy.ops.wm.save_as_mainfile(filepath=BLEND_PATH)
        print("saved", BLEND_PATH)
        return

    show = {"body", "boots", "collar", "top_jacket", "legs_trousers", "hair_sweep", "acc_belt", "mouth"}
    for obj in eyes + buttons:
        show.add(obj.name)
    for obj in skinned:
        if obj is None:
            continue
        hidden = obj.name not in show
        obj.hide_render = hidden
        obj.hide_set(hidden)

    cam, _ = studio(scene, Vector((0, 0, 0.95)))
    render_views(scene, cam, Vector((0, 0, 0.92)))

    for obj in skinned:
        if obj is None:
            continue
        obj.hide_render = False
        obj.hide_set(False)
    for track in arm.animation_data.nla_tracks:
        track.mute = False
    arm.data.pose_position = "POSE"

    export_names = [obj for obj in skinned if obj is not None]
    export_glb(arm, export_names)
    bpy.ops.wm.save_as_mainfile(filepath=BLEND_PATH)
    print("saved", BLEND_PATH)


if __name__ == "__main__":
    main()
