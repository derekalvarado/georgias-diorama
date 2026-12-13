"""
Builds the Snowy Owl model for Georgia's Diorama and exports public/models/snowy_owl.glb.

Run headless (no Blender window needed):
    blender --background --python scripts/blender/build_snowy_owl.py
or with the pip `bpy` module:
    python scripts/blender/build_snowy_owl.py

Style rules (Georgia's call): same simple, chunky, low-poly look as the original
geometric animals. No big eyes, no chibi squish. Same palette as the old owl.

Axes: Blender +X = owl faces forward (beak), +Z = up. The glTF exporter turns +Z into +Y,
so in three.js the owl faces +X with feet at y = 0, exactly like the old procedural owl.
The head is its own node named "owl_head" with its origin at the neck, so the app's
head-swivel animation keeps working.
"""
import math
import os
import random
import sys

import bpy  # must come before bmesh when using the pip bpy module
import bmesh
from mathutils import Vector, Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.abspath(os.path.join(HERE, '..', '..', 'public', 'models', 'snowy_owl.glb'))
if '--out' in sys.argv:
    OUT = os.path.abspath(sys.argv[sys.argv.index('--out') + 1])

rng = random.Random(1006)

# ---------------------------------------------------------------- scene reset
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_rgba(h):
    h = h.lstrip('#')
    return tuple(srgb_to_linear(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4)) + (1.0,)


def make_mat(name, hexcol, rough):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = hex_rgba(hexcol)
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = 0.0
    return m


# Same palette as the old procedural owl (the app re-applies these exact values too)
M = {
    'feather': make_mat('owl_feather', '#F6F6F4', 0.9),
    'shade': make_mat('owl_feather_shade', '#E6E4E0', 0.9),
    'speck': make_mat('owl_speck', '#8E8A86', 0.85),
    'eye': make_mat('owl_eye', '#F2C230', 0.3),
    'pupil': make_mat('owl_pupil', '#1A1614', 0.2),
    'beak': make_mat('owl_beak', '#4A4440', 0.5),
    'talon': make_mat('owl_talon', '#3A3430', 0.5),
}


# ---------------------------------------------------------------- helpers
def new_obj(name, bm, mat, smooth=True):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = smooth
    me.materials.append(mat)
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    return ob


def sphere(name, mat, segs, rings, shape, smooth=True):
    """Unit UV sphere, every vertex pushed through shape(Vector)->Vector."""
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=1.0)
    for v in bm.verts:
        v.co = shape(v.co.copy())
    return new_obj(name, bm, mat, smooth)


def cone(name, mat, segs, r, depth, smooth=False):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=r, radius2=0.0, depth=depth)
    return new_obj(name, bm, mat, smooth)


def xform(ob, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1)):
    ob.location = loc
    ob.rotation_euler = rot
    ob.scale = scale
    return ob


def apply_all(obs):
    for ob in obs:
        ob.data.transform(ob.matrix_basis)
        ob.matrix_basis = Matrix.Identity(4)


def join(name, obs):
    apply_all(obs)
    base = obs[0]
    ctx = {'active_object': base, 'selected_editable_objects': obs, 'selected_objects': obs}
    with bpy.context.temp_override(**ctx):
        bpy.ops.object.join()
    base.name = name
    base.data.name = name
    return base


def surface_point(target, origin, direction):
    """Ray-cast onto an object (in its local space). Returns (point, normal)."""
    hit, loc, nrm, _ = target.ray_cast(Vector(origin), Vector(direction).normalized())
    if not hit:
        raise RuntimeError('ray missed %s from %s' % (target.name, origin))
    return loc, nrm


def chevron(name, mat, w, h):
    """Small flat V-shaped feather mark (4 tris). Lies in the XY plane, +Z is its normal."""
    bm = bmesh.new()
    pts = [(-w, h), (0, 0), (w, h), (w * 0.55, h * 1.6), (0, h * 0.75), (-w * 0.55, h * 1.6)]
    vs = [bm.verts.new((x, y - h * 0.8, 0)) for x, y in pts]
    bm.faces.new([vs[0], vs[1], vs[4], vs[5]])
    bm.faces.new([vs[1], vs[2], vs[3], vs[4]])
    return new_obj(name, bm, mat, smooth=False)


def stick_on(ob, point, normal, up_hint=Vector((0, 0, 1)), lift=0.0018, spin=0.0):
    """Lay a flat decal mesh on a surface point, facing out along the normal."""
    n = normal.normalized()
    t = (up_hint - n * up_hint.dot(n))
    if t.length < 1e-4:
        t = Vector((1, 0, 0))
    t.normalize()
    b = t.cross(n)
    rot = Matrix((b, t, n)).transposed().to_4x4()
    rot = rot @ Matrix.Rotation(spin, 4, 'Z')
    ob.data.transform(rot)
    ob.location = point + n * lift
    return ob


# ---------------------------------------------------------------- body
def body_shape(p):
    x, y, z = p
    k = 1.0 + 0.12 * max(0.0, -z)          # pear shape: fuller at the bottom
    k *= 1.0 - 0.07 * max(0.0, z) ** 2     # broad, round shoulders (no skinny neck)
    if x < 0:
        x *= 0.88                           # flatter back
    else:
        x *= 1.0 + 0.06 * max(0.0, -z)      # round chest
    if z < -0.75:
        z = -0.75 - (z + 0.75) * 0.4        # flat-ish seat over the feet
    return Vector((x * k * 0.145, y * k * 0.15, z * 0.19 + 0.19))


body = sphere('body', M['feather'], 20, 14, body_shape)


# ---------------------------------------------------------------- wings
def wing_parts(side):
    parts = []

    def covert_shape(p):
        x, y, z = p
        # teardrop: round shoulder, pointed tip sweeping down and back
        tip = max(0.0, -z)
        x = x * (1.0 - 0.55 * tip) - 0.55 * tip ** 1.6
        return Vector((x * 0.085, y * 0.03, z * 0.125))

    covert = sphere('wing', M['feather'], 14, 10, covert_shape)
    parts.append(xform(covert, (-0.04, side * 0.142, 0.19), (side * 0.14, 0.32, 0)))

    # three long primary feathers poking out under the covert, fanned toward the tail
    for i, (dx, dz, ang, length) in enumerate([(-0.045, 0.115, 0.62, 0.075),
                                                (-0.06, 0.112, 0.78, 0.08),
                                                (-0.075, 0.108, 0.94, 0.07)]):
        def feather_shape(p, L=length):
            x, y, z = p
            x = x * (1.0 - 0.6 * max(0.0, -z))   # pointy feather tip
            return Vector((x * 0.022, y * 0.008, z * L))

        f = sphere('primary', M['shade'] if i == 1 else M['feather'], 8, 6, feather_shape)
        parts.append(xform(f, (dx, side * (0.138 - i * 0.008), dz), (side * 0.08, ang, 0)))

    apply_all(parts)
    # hug the round body: bend the wing in toward the centre at its front and back
    for ob in parts:
        for v in ob.data.vertices:
            dx = v.co.x + 0.02
            v.co.y -= side * 1.9 * dx * dx
    return parts


wings = wing_parts(1) + wing_parts(-1)


# ---------------------------------------------------------------- tail
tail = []
for i, a in enumerate((-0.32, 0.0, 0.32)):
    def tail_shape(p):
        x, y, z = p
        y = y * (1.0 - 0.35 * max(0.0, -x))
        return Vector((x * 0.055, y * 0.024, z * 0.009))

    t = sphere('tail', M['feather'] if i != 1 else M['shade'], 8, 6, tail_shape)
    xform(t, (-0.15, 0.0, 0.075), (0, -0.55, a))
    tail.append(t)


# ---------------------------------------------------------------- fluffy feathered feet
feet = []
for side in (-1, 1):
    fluff = sphere('foot', M['feather'], 10, 7,
                   lambda p: Vector((p.x * 0.042, p.y * 0.034, max(p.z, -0.35) * 0.026)))
    feet.append(xform(fluff, (0.06, side * 0.055, 0.03)))
    for t in (-0.35, 0.0, 0.35):
        toe = sphere('toe', M['feather'], 6, 5,
                     lambda p: Vector((p.x * 0.022, p.y * 0.012, p.z * 0.011)))
        feet.append(xform(toe, (0.09, side * 0.055 + t * 0.042, 0.013), (0, 0, t * 0.6)))
        claw = cone('talon', M['talon'], 5, 0.0055, 0.024)
        # point forward and curl down a touch
        feet.append(xform(claw, (0.113, side * 0.055 + t * 0.05, 0.009), (0, math.radians(100), t * 0.6)))


# ---------------------------------------------------------------- body speckles
apply_all([body])
specks = []
for i in range(26):
    # back and sides only, like the old owl, a few on the upper chest edges
    a = math.pi * (0.55 + rng.random() * 0.9)
    el = (rng.random() - 0.4) * 1.0
    d = Vector((math.cos(a) * math.cos(el), math.sin(a) * math.cos(el), math.sin(el)))
    origin = Vector((0, 0, 0.19)) + d * 0.5
    try:
        pt, nrm = surface_point(body, origin, -d)
    except RuntimeError:
        continue
    s = chevron('speck', M['speck'], 0.011, 0.006 + rng.random() * 0.003)
    specks.append(stick_on(s, pt, nrm, spin=(rng.random() - 0.5) * 0.4))

for side_parts in (wings[0:4], wings[4:8]):
    covert = side_parts[0]
    side = 1 if covert.data.vertices[0].co.y > 0 else -1
    # two loose rows of chevrons across each wing
    for row, z in enumerate((0.25, 0.20, 0.155)):
        for j in range(3 - (row == 2)):
            x = -0.045 + j * 0.035 + row * 0.01 + (rng.random() - 0.5) * 0.01
            try:
                pt, nrm = surface_point(covert, (x, side * 0.4, z), (0, -side, 0))
            except RuntimeError:
                continue
            s = chevron('wspeck', M['speck'], 0.012, 0.007)
            specks.append(stick_on(s, pt, nrm, spin=side * 0.25, lift=0.0015))

owl_body = join('owl_body', [body] + wings + tail + feet + specks)


# ---------------------------------------------------------------- head
NECK = Vector((0.0, 0.0, 0.33))   # head pivot (matches old head group height, a bit lower)
HC = Vector((0.01, 0.0, 0.045))    # skull centre relative to the pivot

DISC = 0.95   # facial disc radius in radians around the forward axis


def skull_shape(p):
    x, y, z = p
    d = math.acos(max(-1.0, min(1.0, x)))   # angle from straight ahead
    r = 1.0
    if d < DISC:
        r -= 0.24 * (1.0 - (d / DISC) ** 2)   # dished owl face
    r += 0.08 * math.exp(-((d - DISC - 0.02) / 0.13) ** 2)   # soft ruff around the face
    if z < -0.2:
        r *= 1.0 + 0.2 * (-z - 0.2)          # cheeks blend down into the chest
    if z > 0:
        r *= 1.0 - 0.10 * z * z              # flat-topped owl head
    q = Vector((x, y, z)) * r
    return Vector((q.x * 0.105, q.y * 0.126, q.z * 0.1)) + HC


skull = sphere('skull', M['feather'], 22, 16, skull_shape)
apply_all([skull])

head_parts = [skull]
for side in (-1, 1):
    ey, ez = side * 0.043, HC.z + 0.014
    pt, nrm = surface_point(skull, (0.3, ey, ez), (-1, 0, 0))
    iris = sphere('iris', M['eye'], 12, 8,
                  lambda p: Vector((p.x * 0.010, p.y * 0.024, p.z * 0.024)))
    xform(iris, pt + Vector((0.002, 0, 0)), (0, 0, side * -0.25))
    pupil = sphere('pupil', M['pupil'], 10, 6,
                   lambda p: Vector((p.x * 0.006, p.y * 0.012, p.z * 0.012)))
    xform(pupil, pt + Vector((0.0085, side * -0.0015, 0)), (0, 0, side * -0.25))
    head_parts += [iris, pupil]

# beak tucked into the feathers, with a little white feather tuft above it
pt, _ = surface_point(skull, (0.3, 0, HC.z - 0.018), (-1, 0, 0))
beak = cone('beak', M['beak'], 6, 0.015, 0.04)
xform(beak, pt + Vector((0.008, 0, -0.002)), (0, math.radians(122), 0))
head_parts += [beak]

# a few chevrons across the crown and back of the head
for i, (az, el) in enumerate([(2.6, 0.9), (3.1, 0.95), (3.6, 0.9), (2.9, 0.55), (3.4, 0.55)]):
    d = Vector((math.cos(az) * math.cos(el), math.sin(az) * math.cos(el), math.sin(el)))
    pt, nrm = surface_point(skull, HC + d * 0.4, -d)
    s = chevron('hspeck', M['speck'], 0.009, 0.005)
    head_parts.append(stick_on(s, pt, nrm, spin=(rng.random() - 0.5) * 0.3, lift=0.0015))

owl_head = join('owl_head', head_parts)
owl_head.location = NECK

# ---------------------------------------------------------------- root + export
root = bpy.data.objects.new('snowy_owl', None)
scene.collection.objects.link(root)
owl_body.parent = root
owl_head.parent = root

tris = sum(len(p.vertices) - 2 for ob in (owl_body, owl_head) for p in ob.data.polygons)
print('triangles:', tris)

os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.export_scene.gltf(
    filepath=OUT,
    export_format='GLB',
    export_apply=True,
    export_yup=True,
    export_texcoords=False,
    export_normals=True,
    export_materials='EXPORT',
    export_cameras=False,
    export_lights=False,
    export_animations=False,
)
print('wrote', OUT, os.path.getsize(OUT), 'bytes')
