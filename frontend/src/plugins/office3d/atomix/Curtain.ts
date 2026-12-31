import * as T from 'three'
import type { Assets } from './Assets'
import { grade, podium, storey } from './TowerProfile'

// Shared world-space bays keep the upper and lower curtain walls aligned across the section.
export function curtain(art: Assets, sunset: { value: number }, style: number, flat = false) {
  const unit = [1.226, 1.89, 2.45, 1.565, 1.464, 2.13, 1.349][style]
  const frame = [0.025, 0.087, 0.111, 0.026, 0.042, 0.06, 0.022][style]
  const spandrel = [0.024, 0.178, 0.278, 0.263, 0.081, 0.13, 0.109][style]
  const masonry = [0x1f4059, 0xc0b8a9, 0xa39586, 0x273440, 0x363638, 0xd0c4b2, 0x576578][style]
  const glass = [flat ? 0x8299a6 : 0x68b3cc, 0xb3cde1, 0xddded8, 0x87abc3, 0x9ba9ad, 0xf9efe3, 0x91b9ca][style]
  const mat = new T.MeshPhysicalMaterial({
    metalness: 0.65,
    roughness: 0.17,
    clearcoat: style === 0 ? .49 : .34,
    clearcoatRoughness: 0.088,
    envMapIntensity: style === 0 ? .46 : .28,
  })
  mat.name = style === 0 ? 'ATOMS low-e glazing' : 'District glazing ' + style
  // Only the HDR pass uses alpha to store reflection weights. The direct canvas
  // needs opaque pixels so compositing doesn't bleach distant, fogged buildings.
  const reflection = { value: 0 }
  mat.onBeforeRender = renderer => {
    reflection.value = renderer.getRenderTarget() ? 0.14 : 0
  }
  mat.customProgramCacheKey = () => flat ? 'hk-flat' : style === 0 ? 'ai-curved' : 'district-flat'
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      curtainEnv: { value: art.hdr },
      curtainNight: sunset,
      curtainReflection: reflection,
      stoneColor: { value: new T.Color(masonry) },
      glassColor: { value: new T.Color(glass) },
      section: { value: new T.Vector4(unit, frame, spandrel, style === 0 ? storey : 3.647 + style * 0.091) },
    })
    const vary = 'varying vec3 facadeLocal; varying vec3 facadePosition; varying vec3 facadeNormal;\n'
    shader.vertexShader =
      vary +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `
    #include <project_vertex>
    facadeLocal=transformed;
    facadeNormal=normalize(mat3(modelMatrix)*normal);
    facadePosition=(modelMatrix*vec4(transformed,1.)).xyz;
    `,
      )
    shader.fragmentShader =
      vary +
      `
    uniform sampler2D curtainEnv;
    uniform vec3 stoneColor,glassColor;
    uniform vec4 section;
    uniform float curtainNight, curtainReflection;
    float windowHash(vec2 v){return fract(52.982*fract(dot(v,vec2(.06711056,.00583715))));}
    ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      vec3 fn=normalize(facadeNormal);
      vec3 eye=normalize(facadePosition-cameraPosition);
      vec3 ft=vec3(fn.z,0.,-fn.x);
      // A tangent dot product collapses to zero on a circular facade. Use arc length
      // in local space to keep the panes attached as floors slide apart.
      vec2 grid=${flat
        ? 'vec2(dot(facadeLocal,ft)/(abs(fn.z)>.5 ? 1.2266667 : 1.2315),(facadeLocal.y+.55)/section.w)'
        : style === 0
        ? 'vec2(atan(facadeLocal.x,facadeLocal.z)*(96./6.2831853), (facadeLocal.y+.55)/section.w)'
        : 'vec2(dot(facadePosition,ft)/section.x,(facadePosition.y+.55)/section.w)'};
      ${style === 0 && !flat ? `
      // The podium has taller lobby panes and a stepped series of window openings.
      // Keep their transoms behind the spandrels instead of cutting across the glass.
      if(facadeLocal.y < ${(podium + 2 * storey).toFixed(2)}) {
        float level=facadeLocal.y-(${grade.toFixed(2)});
        if(level<4.85) grid.y=(level-.17)/4.68-20.;
        else if(level<8.11) grid.y=(level-4.85)/3.26-19.;
        else if(level<14.6) grid.y=(level-8.11)/4.-18.;
        else if(level<23.4) grid.y=(level-15.15)/3.8-16.;
        else grid.y=(level-23.4)/2.8-14.;
      }
      ` : ''}

      vec2 win=fract(grid);
      vec2 edge=min(win,1.-win);
      vec2 aa=min(fwidth(grid)*.49,vec2(.165));
      vec2 inside=smoothstep(section.yz-aa,section.yz+aa+.002,edge);
      float pane=inside.x*inside.y*(1.-abs(fn.y));
      float seed=windowHash(floor(grid)+floor(facadePosition.xz*.023)*29.18);
      float row=windowHash(vec2(floor(grid.y),floor(grid.x*.32)));
      // Wide-angle city reflection with independent slight deviations per glazing unit.
      vec3 reflectRay=reflect(eye,fn);
      reflectRay.y+=.021*(seed-.5)+.002*sin(win.y*6.283);
      reflectRay+=ft*(.014*(row-.5)+.005*sin(win.x*6.283));
      vec2 eq=equirectUv(normalize(reflectRay));
      vec3 photo=texture2D(curtainEnv,eq).rgb;
      photo=photo/(1.+photo*.91);
      float fres=pow(1.-max(0.,dot(fn,-eye)),3.);
      float skyMix=smoothstep(-.15,.35,reflectRay.y);
      photo=mix(photo,vec3(.32,.52,.74)+.18*reflectRay.y,skyMix*.26);
      // Recessed interior. Light strips and mullion shadows move in parallax.
      vec2 off=vec2(dot(eye,ft),eye.y)/max(.18,abs(dot(eye,fn)));
      vec2 room=win+off*vec2(.43,.228);
      vec2 back=fract(room+row);
      float drape=step(.62,row)*smoothstep(.62+seed*.37,.64+seed*.37,win.y);
      float ribs=.76+.23*sin(265.*win.y);
      float light=step(.54,row)*step(.16,seed);
      float desk=step(.3,back.x)*step(back.x,.61)*step(back.y,.42);
      float strip=step(.17,back.x)*step(back.x,.88)*step(.851,back.y)*step(back.y,.898);
      vec3 office=vec3(.035,.041,.05)*(.55+row)*(1.-.8*desk);
      // A suite shares a lamp temperature. The blinds and sill still differ by pane.
      vec3 lamp=mix(vec3(.57,.78,1.),vec3(1.,.711,.43),smoothstep(.63,.79,row));
      office+=lamp*light*(.022+curtainNight*.58)*(.33+strip*1.53+back.y*.59)*(.67+seed*.55);
      office=mix(office,vec3(.229,.207,.171)*ribs*(1.-.72*curtainNight),drape);
      float reveal=smoothstep(.0,.046,win.x-section.y)*smoothstep(.0,.082,1.-win.y-section.z);
      ${style === 0 ? `
      // Nearby buildings occupy more of the field of view at the lower floors.
      // Blend a horizon-weighted HDR sample to retain their vertical edges from above.
      vec3 nearRay=normalize(reflectRay*vec3(1.,.31,1.));
      vec3 skyline=texture2D(curtainEnv,equirectUv(nearRay)).rgb;
      skyline/=1.+skyline*.88;
      float elevation=smoothstep(${grade.toFixed(2)},18.,facadeLocal.y);
      photo=mix(photo,skyline,.54-.23*elevation-.12*skyMix);
      float horizon=1.-smoothstep(.0,.63,abs(reflectRay.y));
      photo+=vec3(.052,.088,.14)*(.48+fres*.52+horizon*.39);
      // Reflection of a run of neighbouring blocks in the curved unitised
      // glass. A single angular coordinate keeps edges continuous over bays.
      float azimuth=atan(reflectRay.x,reflectRay.z)*2.864789;
      float block=windowHash(vec2(floor(azimuth),3.7));
      float reflectedHeight=elevation + reflectRay.y*(.56+.63*block);
      float roofline=.20+block*.56;
      float width=abs(fract(azimuth)-.5);
      float coverage=(1.-smoothstep(.39,.435,width))*(1.-smoothstep(roofline-.016,roofline+.016,reflectedHeight));
      float courses=smoothstep(.1,.28,fract(reflectedHeight*23.));
      photo*=mix(vec3(1.),vec3(.48,.59,.66)*(.78+courses*.3),coverage*.78);
      photo*=.95+.25*horizon;
      ` : ''}
      vec3 sheen=photo*glassColor*(.726+seed*.165+fres*.636)*mix(1.,.094,curtainNight);
      vec3 interior=${style === 0 ? `office*mix(.18,.78,curtainNight) + sheen*1.19 + vec3(.011,.039,.068)*(1.-curtainNight)` : `office+sheen`};
      float mid=1.-.75*(1.-smoothstep(.006,.014+aa.x,abs(win.x-.5)))*step(1.69,section.x);
      float gasket=mix(.39,1.,reveal)*mid;
      ${style === 0 ? `
      // Recessed panels see less of the sky, particularly under the entrance canopy.
      float aboveGrade=facadeLocal.y-(${grade.toFixed(2)});
      float portico=(1.-smoothstep(8.05,8.55,aboveGrade))*smoothstep(.66,.93,fn.z);
      float recess=mix(.57,.17,smoothstep(14.9,26.2,aboveGrade));
      float soffit=1.-(recess+.16)*smoothstep(.65,1.,win.y);
      float skyLine=smoothstep(-.79,.27,reflectRay.y);
      interior+=vec3(.043,.077,.085)*skyLine*(1.-curtainNight);
      // Frit band, aluminium highlights and the ceiling shadow behind each transom.
      interior*=.71+.29*smoothstep(.025,.22,win.y);
      interior+=vec3(.08,.12,.14)*(1.-smoothstep(.021,.065+aa.x,abs(win.x-.067)))*(1.-curtainNight);
      interior*=mix(vec3(1.),vec3(.41,.37,.32),portico*(1.-curtainNight));
      interior*=soffit;
      ` : ''}
      diffuseColor.rgb=mix(stoneColor*(.79+.22*row),glassColor*.091,pane);
      `,
        )
        .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a=1.-curtainReflection*pane;')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.69,.092+seed*.087,pane);')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=mix(.18,.47,pane);')
        .replace(
          '#include <emissivemap_fragment>',
          `
      #include <emissivemap_fragment>
      totalEmissiveRadiance += pane*interior*gasket;
      `,
        )
  }
  return mat
}
