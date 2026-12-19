import * as T from 'three'
import type { Assets } from './Assets'
import { storey } from './TowerProfile'

// Shared world-space bays keep the upper and lower curtain walls aligned across the section.
export function curtain(art: Assets, sunset: { value: number }, style: number) {
  const unit = [1.226, 1.89, 2.45, 1.565, 1.464, 2.13, 1.349][style]
  const frame = [0.025, 0.087, 0.111, 0.026, 0.042, 0.06, 0.022][style]
  const spandrel = [0.024, 0.178, 0.278, 0.263, 0.081, 0.13, 0.109][style]
  const masonry = [0x1f4059, 0xc0b8a9, 0xa39586, 0x273440, 0x363638, 0xd0c4b2, 0x576578][style]
  const glass = [0x2279bf, 0xb3cde1, 0xddded8, 0xa1b6c7, 0x9ba9ad, 0xf9efe3, 0x91b9ca][style]
  const mat = new T.MeshPhysicalMaterial({
    metalness: 0.65,
    roughness: 0.17,
    clearcoat: 0.34,
    clearcoatRoughness: 0.088,
    envMapIntensity: 0.28,
  })
  // Only the HDR pass uses alpha to store reflection weights. The direct canvas
  // needs opaque pixels so compositing doesn't bleach distant, fogged buildings.
  const reflection = { value: 0 }
  mat.onBeforeRender = renderer => {
    reflection.value = renderer.getRenderTarget() ? .22 : 0
  }
  mat.customProgramCacheKey = () => style === 0 ? 'vnpt-curved' : 'district-flat'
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
      vec2 grid=${style === 0
        ? 'vec2(atan(facadeLocal.x,facadeLocal.z)*(96./6.2831853), (facadeLocal.y+.55)/section.w)'
        : 'vec2(dot(facadePosition,ft)/section.x,(facadePosition.y+.55)/section.w)'};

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
      office+=vec3(1.,.78,.5)*light*(.022+curtainNight*.58)*(.48+strip*1.53+back.y*.5);
      office=mix(office,vec3(.229,.207,.171)*ribs*(1.-.72*curtainNight),drape);
      float reveal=smoothstep(.0,.046,win.x-section.y)*smoothstep(.0,.082,1.-win.y-section.z);
      ${style === 0 ? `
      // Keep the bright strip of sky between nearby buildings as the camera orbits.
      float horizon=1.-smoothstep(.0,.39,abs(reflectRay.y));
      float azimuth=atan(reflectRay.x,reflectRay.z);
      float skyline=smoothstep(.58,.94,.5+.5*cos(azimuth*5.+.35));
      photo*=.66+.47*skyline+.21*horizon;
      photo+=vec3(.39,.49,.64)*skyline*horizon;
      ` : ''}
      vec3 sheen=photo*glassColor*(.726+seed*.165+fres*.636)*mix(1.,.094,curtainNight);
      vec3 interior=${style === 0 ? `office*mix(.19,.78,curtainNight) + sheen*1.22 + vec3(.002,.012,.035)*(1.-curtainNight)` : `office+sheen`};
      float mid=1.-.75*(1.-smoothstep(.006,.014+aa.x,abs(win.x-.5)))*step(1.69,section.x);
      float gasket=mix(.47,1.,reveal)*mid;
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
