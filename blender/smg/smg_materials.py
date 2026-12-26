"""Materials for the steampunk SMG (procedural PBR, Cycles)."""
import bpy
import math


def srgb(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4)]
    lin = [(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4) for v in c]
    return (lin[0], lin[1], lin[2], 1.0)


def _set(node, name, val):
    if name in node.inputs:
        node.inputs[name].default_value = val


def _mix_rgb(nt, blend='MIX', fac=1.0):
    n = nt.nodes.new('ShaderNodeMix')
    n.data_type = 'RGBA'
    n.blend_type = blend
    n.clamp_factor = True
    n.inputs[0].default_value = fac
    return n


def _mix_float(nt, fac=0.5):
    n = nt.nodes.new('ShaderNodeMix')
    n.data_type = 'FLOAT'
    n.clamp_factor = True
    n.inputs[0].default_value = fac
    return n


def _ramp(nt, stops, interp='LINEAR'):
    n = nt.nodes.new('ShaderNodeValToRGB')
    cr = n.color_ramp
    cr.interpolation = interp
    while len(cr.elements) > 1:
        cr.elements.remove(cr.elements[-1])
    cr.elements[0].position = stops[0][0]
    cr.elements[0].color = stops[0][1] if len(stops[0][1]) == 4 else (*stops[0][1], 1.0)
    for pos, col in stops[1:]:
        e = cr.elements.new(pos)
        e.color = col if len(col) == 4 else (*col, 1.0)
    return n


def mat_metal(name, base_hex, patina_hex, wear_hex, rough_lo=0.30, rough_hi=0.46,
              wear_lo=0.20, wear_hi=0.32, noise_scale=14.0, bump_scale=240.0,
              bump_strength=0.22, bump_dist=0.0007, ao_strength=0.55, edge_pos=(0.515, 0.60),
              metallic=1.0, coat=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes.get('Principled BSDF')
    tc = nt.nodes.new('ShaderNodeTexCoord')
    mp = nt.nodes.new('ShaderNodeMapping')
    nt.links.new(tc.outputs['Object'], mp.inputs['Vector'])
    mp.inputs['Scale'].default_value = (1, 1, 1)

    # base patina variation
    noise = nt.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = noise_scale
    noise.inputs['Detail'].default_value = 7.0
    noise.inputs['Roughness'].default_value = 0.62
    noise.inputs['Distortion'].default_value = 0.35
    nt.links.new(mp.outputs['Vector'], noise.inputs['Vector'])
    ramp_col = _ramp(nt, [
        (0.30, srgb(patina_hex)),
        (0.50, srgb(base_hex)),
        (0.72, srgb(patina_hex)),
    ])

    # fine bump / scratches
    noise_b = nt.nodes.new('ShaderNodeTexNoise')
    noise_b.inputs['Scale'].default_value = bump_scale
    noise_b.inputs['Detail'].default_value = 4.0
    noise_b.inputs['Roughness'].default_value = 0.7
    noise_b.inputs['Distortion'].default_value = 0.2
    nt.links.new(mp.outputs['Vector'], noise_b.inputs['Vector'])
    bump = nt.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = bump_strength
    bump.inputs['Distance'].default_value = bump_dist
    nt.links.new(noise_b.outputs['Fac'], bump.inputs['Height'])
    nt.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])

    # edge wear from geometry pointiness
    geo = nt.nodes.new('ShaderNodeNewGeometry')
    wear_ramp = nt.nodes.new('ShaderNodeValToRGB')
    wear_ramp.color_ramp.interpolation = 'EASE'
    wear_ramp.color_ramp.elements[0].position = edge_pos[0]
    wear_ramp.color_ramp.elements[0].color = (0, 0, 0, 1)
    wear_ramp.color_ramp.elements[1].position = edge_pos[1]
    wear_ramp.color_ramp.elements[1].color = (1, 1, 1, 1)
    nt.links.new(geo.outputs['Pointiness'], wear_ramp.inputs['Fac'])

    # AO crevice darkening
    ao = nt.nodes.new('ShaderNodeAmbientOcclusion')
    ao.samples = 8
    ao.inputs['Distance'].default_value = 0.018
    ao_ramp = _ramp(nt, [(0.35, (0.18, 0.18, 0.18, 1)), (1.0, (1, 1, 1, 1))])

    # mix patina color with wear
    wear_col = _ramp(nt, [(0.0, srgb(wear_hex)), (1.0, srgb(wear_hex))])
    mix1 = _mix_rgb(nt, 'MIX')
    mix2 = _mix_rgb(nt, 'MULTIPLY', fac=ao_strength)

    nt.links.new(noise.outputs['Fac'], ramp_col.inputs['Fac'])
    nt.links.new(ramp_col.outputs['Color'], mix1.inputs[6])
    nt.links.new(wear_ramp.outputs['Color'], mix1.inputs[0])
    nt.links.new(wear_col.outputs['Color'], mix1.inputs[7])
    # AO multiply (factor via mix2 fac, B=ao_ramp)
    nt.links.new(mix1.outputs[2], mix2.inputs[6])
    nt.links.new(ao.outputs['AO'], ao_ramp.inputs['Fac'])
    nt.links.new(ao_ramp.outputs['Color'], mix2.inputs[7])
    nt.links.new(mix2.outputs[2], bsdf.inputs['Base Color'])

    # roughness: noise range mixed with wear & AO
    rr = nt.nodes.new('ShaderNodeMapRange')
    rr.inputs['From Min'].default_value = 0.30
    rr.inputs['From Max'].default_value = 0.72
    rr.inputs['To Min'].default_value = rough_lo
    rr.inputs['To Max'].default_value = rough_hi
    nt.links.new(noise.outputs['Fac'], rr.inputs['Value'])
    mixr1 = _mix_float(nt, 0.5)
    nt.links.new(wear_ramp.outputs['Color'], mixr1.inputs[0])
    nt.links.new(rr.outputs['Result'], mixr1.inputs[2])
    mixr1.inputs[3].default_value = wear_lo
    # crevice rougher
    mixr2 = _mix_float(nt, 0.5)
    mixr2.inputs[2].default_value = 0.0
    nt.links.new(ao_ramp.outputs['Color'], mixr2.inputs[0])
    nt.links.new(mixr1.outputs[0], mixr2.inputs[3])
    # combine: use map range on AO inverted -> simpler add rough via math
    add_r = nt.nodes.new('ShaderNodeMath')
    add_r.operation = 'MULTIPLY_ADD'
    add_r.inputs[1].default_value = 0.18
    add_r.inputs[2].default_value = 0.0
    nt.links.new(ao_ramp.outputs['Color'], add_r.inputs[0])
    # ao_ramp 0=crevice/dark => subtract? use 1-ao
    inv = nt.nodes.new('ShaderNodeMath'); inv.operation = 'SUBTRACT'; inv.inputs[0].default_value = 1.0
    nt.links.new(ao_ramp.outputs['Color'], inv.inputs[1])
    add_r.inputs[0].default_value = 0.0
    nt.links.new(inv.outputs[0], add_r.inputs[0])
    add_r.inputs[1].default_value = 0.22
    add_r.inputs[2].default_value = 0.0
    add2 = nt.nodes.new('ShaderNodeMath'); add2.operation = 'ADD'
    nt.links.new(mixr1.outputs[0], add2.inputs[0])
    nt.links.new(add_r.outputs[0], add2.inputs[1])
    nt.links.new(add2.outputs[0], bsdf.inputs['Roughness'])

    _set(bsdf, 'Metallic', metallic)
    if coat > 0:
        _set(bsdf, 'Coat Weight', coat)
        _set(bsdf, 'Coat Roughness', 0.12)
    return m


def mat_wood(name, dark='#22120a', mid='#422614', light='#684323', worn='#8f6a43', rot_y=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes.get('Principled BSDF')
    tc = nt.nodes.new('ShaderNodeTexCoord')
    mp = nt.nodes.new('ShaderNodeMapping')
    nt.links.new(tc.outputs['Object'], mp.inputs['Vector'])
    mp.inputs['Scale'].default_value = (0.32, 21.0, 27.0)
    if rot_y:
        mp.inputs['Rotation'].default_value = (0.0, rot_y, 0.0)

    # main grain noise: stretched along X
    noise = nt.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 5.2
    noise.inputs['Detail'].default_value = 10.0
    noise.inputs['Roughness'].default_value = 0.64
    noise.inputs['Distortion'].default_value = 1.75
    nt.links.new(mp.outputs['Vector'], noise.inputs['Vector'])
    grain = _ramp(nt, [
        (0.32, srgb(dark)),
        (0.44, srgb(mid)),
        (0.60, srgb(light)),
        (0.78, srgb(light)),
    ])
    nt.links.new(noise.outputs['Fac'], grain.inputs['Fac'])

    # fine dark grain lines
    mp2 = nt.nodes.new('ShaderNodeMapping')
    nt.links.new(tc.outputs['Object'], mp2.inputs['Vector'])
    mp2.inputs['Scale'].default_value = (0.42, 32.0, 40.0)
    if rot_y:
        mp2.inputs['Rotation'].default_value = (0.0, rot_y, 0.0)
    n_lines = nt.nodes.new('ShaderNodeTexNoise')
    n_lines.inputs['Scale'].default_value = 7.5
    n_lines.inputs['Detail'].default_value = 7.0
    n_lines.inputs['Roughness'].default_value = 0.74
    n_lines.inputs['Distortion'].default_value = 3.0
    nt.links.new(mp2.outputs['Vector'], n_lines.inputs['Vector'])
    lines = _ramp(nt, [(0.42, (0.14, 0.085, 0.05, 1)), (0.57, (1, 1, 1, 1))])

    # big tonal blotches
    n_big = nt.nodes.new('ShaderNodeTexNoise')
    n_big.inputs['Scale'].default_value = 2.8
    n_big.inputs['Detail'].default_value = 4.0
    n_big.inputs['Roughness'].default_value = 0.55
    nt.links.new(tc.outputs['Object'], n_big.inputs['Vector'])
    blotch = _ramp(nt, [(0.32, (0.52, 0.46, 0.40, 1)), (0.65, (1.08, 1.04, 1.0, 1))])

    mul1 = _mix_rgb(nt, 'MULTIPLY', fac=1.0)
    nt.links.new(grain.outputs['Color'], mul1.inputs[6])
    nt.links.new(blotch.outputs['Color'], mul1.inputs[7])
    mul2 = _mix_rgb(nt, 'MULTIPLY', fac=0.66)
    nt.links.new(mul1.outputs[2], mul2.inputs[6])
    nt.links.new(lines.outputs['Color'], mul2.inputs[7])

    # edge wear lightens wood slightly
    geo = nt.nodes.new('ShaderNodeNewGeometry')
    wear = nt.nodes.new('ShaderNodeValToRGB')
    wear.color_ramp.interpolation = 'EASE'
    wear.color_ramp.elements[0].position = 0.575
    wear.color_ramp.elements[0].color = (0, 0, 0, 1)
    wear.color_ramp.elements[1].position = 0.675
    wear.color_ramp.elements[1].color = (1, 1, 1, 1)
    nt.links.new(geo.outputs['Pointiness'], wear.inputs['Fac'])
    mixw = _mix_rgb(nt, 'MIX')
    nt.links.new(wear.outputs['Color'], mixw.inputs[0])
    nt.links.new(mul2.outputs[2], mixw.inputs[6])
    mixw.inputs[7].default_value = srgb(worn)
    nt.links.new(mixw.outputs[2], bsdf.inputs['Base Color'])

    # bump: grain lines + micro pores
    bump = nt.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.28
    bump.inputs['Distance'].default_value = 0.0007
    nt.links.new(n_lines.outputs['Color'], bump.inputs['Height'])
    bump2 = nt.nodes.new('ShaderNodeBump')
    bump2.inputs['Strength'].default_value = 0.12
    bump2.inputs['Distance'].default_value = 0.0004
    n_micro = nt.nodes.new('ShaderNodeTexNoise')
    n_micro.inputs['Scale'].default_value = 420.0
    n_micro.inputs['Detail'].default_value = 4.0
    nt.links.new(tc.outputs['Object'], n_micro.inputs['Vector'])
    nt.links.new(n_micro.outputs['Fac'], bump2.inputs['Height'])
    nt.links.new(bump.outputs['Normal'], bump2.inputs['Normal'])
    nt.links.new(bump2.outputs['Normal'], bsdf.inputs['Normal'])

    # roughness variation
    rr = nt.nodes.new('ShaderNodeMapRange')
    rr.inputs['From Min'].default_value = 0.3
    rr.inputs['From Max'].default_value = 0.75
    rr.inputs['To Min'].default_value = 0.42
    rr.inputs['To Max'].default_value = 0.58
    nt.links.new(noise.outputs['Fac'], rr.inputs['Value'])
    nt.links.new(rr.outputs['Result'], bsdf.inputs['Roughness'])
    _set(bsdf, 'Metallic', 0.0)
    _set(bsdf, 'Coat Weight', 0.10)
    _set(bsdf, 'Coat Roughness', 0.22)
    _set(bsdf, 'Specular IOR Level', 0.38)
    _set(bsdf, 'IOR', 1.5)
    return m


def mat_simple(name, hex_col, rough=0.5, metallic=0.0, transmission=0.0, emission=0.0, coat=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = srgb(hex_col)
    _set(bsdf, 'Metallic', metallic)
    _set(bsdf, 'Roughness', rough)
    if transmission > 0:
        _set(bsdf, 'Transmission Weight', transmission)
        _set(bsdf, 'IOR', 1.48)
    if emission > 0:
        _set(bsdf, 'Emission Color', srgb(hex_col))
        _set(bsdf, 'Emission Strength', emission)
    if coat > 0:
        _set(bsdf, 'Coat Weight', coat)
    return m


def mat_dial(name='dial_cream'):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes.get('Principled BSDF')
    tc = nt.nodes.new('ShaderNodeTexCoord')
    n = nt.nodes.new('ShaderNodeTexNoise')
    n.inputs['Scale'].default_value = 180.0
    n.inputs['Detail'].default_value = 5.0
    nt.links.new(tc.outputs['Object'], n.inputs['Vector'])
    ramp = _ramp(nt, [(0.35, srgb('#8e8368')), (0.65, srgb('#b5a98b')), (0.85, srgb('#a09478'))])
    nt.links.new(n.outputs['Fac'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], bsdf.inputs['Base Color'])
    _set(bsdf, 'Roughness', 0.42)
    _set(bsdf, 'Coat Weight', 0.25)
    _set(bsdf, 'Coat Roughness', 0.1)
    return m


def build_materials():
    M = {}
    M['steel'] = mat_metal('steel_blued', base_hex='#33373b', patina_hex='#1a1d1f', wear_hex='#7f868d',
                           rough_lo=0.33, rough_hi=0.48, wear_lo=0.21, wear_hi=0.32, noise_scale=24.0,
                           bump_scale=280.0, bump_strength=0.24, edge_pos=(0.532, 0.638))
    M['steel_dark'] = mat_metal('steel_dark', base_hex='#23282d', patina_hex='#111417', wear_hex='#5a626a',
                                rough_lo=0.41, rough_hi=0.56, wear_lo=0.27, wear_hi=0.38, noise_scale=28.0,
                                bump_scale=300.0, bump_strength=0.28, edge_pos=(0.535, 0.642))
    M['steel_bare'] = mat_metal('steel_bare', base_hex='#3f454c', patina_hex='#25292d', wear_hex='#868e96',
                                rough_lo=0.25, rough_hi=0.39, wear_lo=0.15, wear_hi=0.25, noise_scale=20.0,
                                bump_scale=260.0, bump_strength=0.18, edge_pos=(0.528, 0.635))
    M['brass'] = mat_metal('brass_aged', base_hex='#715a34', patina_hex='#332817', wear_hex='#a98c5d',
                           rough_lo=0.36, rough_hi=0.55, wear_lo=0.21, wear_hi=0.33, noise_scale=23.0,
                           bump_scale=235.0, bump_strength=0.32, edge_pos=(0.532, 0.634), ao_strength=0.62)
    M['brass_dark'] = mat_metal('brass_patina', base_hex='#534020', patina_hex='#271d0d', wear_hex='#8f7750',
                                rough_lo=0.40, rough_hi=0.58, wear_lo=0.24, wear_hi=0.36, noise_scale=25.0,
                                bump_scale=245.0, bump_strength=0.36, edge_pos=(0.535, 0.637), ao_strength=0.62)
    M['copper'] = mat_metal('copper', base_hex='#a75e3a', patina_hex='#623725', wear_hex='#dd9b72',
                            rough_lo=0.25, rough_hi=0.41, wear_lo=0.15, wear_hi=0.25, noise_scale=22.0,
                            bump_scale=240.0, bump_strength=0.20, edge_pos=(0.53, 0.632))
    M['wood'] = mat_wood('wood_walnut', dark='#2c1307', mid='#4c230d', light='#6e3412', worn='#8a5630')
    M['wood_dark'] = mat_wood('wood_walnut_dark', dark='#220f08', mid='#3a1d0f', light='#542d16', worn='#714a2c')
    M['wood_grip'] = mat_wood('wood_walnut_grip', dark='#2c1307', mid='#4c230d', light='#6e3412',
                              worn='#8a5630', rot_y=math.radians(76.0))
    M['dial'] = mat_dial('dial_cream')
    M['ink'] = mat_simple('dial_ink', '#14110e', rough=0.55)
    M['red'] = mat_simple('dial_red', '#8e2f1f', rough=0.5)
    M['glass'] = mat_simple('dial_glass', '#ffffff', rough=0.03, transmission=0.94, coat=0.3)
    M['black'] = mat_simple('void_black', '#030303', rough=0.85)
    M['red_felt'] = mat_simple('red_seal', '#7a1e14', rough=0.7)
    return M
