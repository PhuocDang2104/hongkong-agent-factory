import * as T from 'three'

// Single HDR resolve. The opaque curtain material writes its reflection weight into alpha.
// The environment already in the color buffer covers rays which leave the screen.
export function develop(web: T.WebGLRenderer) {
  const depth = new T.DepthTexture(1, 1, T.UnsignedIntType)
  depth.minFilter = depth.magFilter = T.NearestFilter
  const film = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    depthTexture: depth,
    depthBuffer: true,
    samples: Math.min(4, web.capabilities.maxSamples),
  })
  const uniforms = {
    colorBuffer: { value: film.texture },
    zBuffer: { value: depth },
    pixel: { value: new T.Vector2() },
    projection: { value: new T.Matrix4() },
    unproject: { value: new T.Matrix4() },
  }
  const material = new T.ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: `
      varying vec2 st;
      void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: `
      varying vec2 st;
      uniform sampler2D colorBuffer;
      uniform sampler2D zBuffer;
      uniform mat4 projection,unproject;
      uniform vec2 pixel;
      vec3 atDepth(vec2 uv){
        vec4 h=unproject*vec4(uv*2.-1.,texture2D(zBuffer,uv).x*2.-1.,1.);
        return h.xyz/h.w;
      }
      float horizon(vec3 p,vec3 normal,vec2 delta,float reach){
        vec3 d=atDepth(st+delta)-p;
        float distance2=max(.000001,dot(d,d));
        return max(0.,dot(normal,d)*inversesqrt(distance2)-.105)*
          (1.-smoothstep(.06*reach,reach,distance2));
      }
      float contact(vec3 p,vec3 normal){
        float reach=clamp(-p.z*.017,.28,2.1);
        float r=clamp(reach*projection[1][1]/(-2.*p.z*pixel.y),3.,16.);
        float obscurance=0.;
        // Integrate the occluded angle in six directions, using near and far depth taps.
        for(int i=0;i<6;i++){
          float a=float(i)*1.0471976+.279;
          vec2 dv=vec2(sin(a),cos(a))*pixel;
          obscurance+=max(horizon(p,normal,dv*2.,reach*reach),
                         horizon(p,normal,dv*r,reach*reach));
        }
        return 1.-min(.39,obscurance*.121);
      }
      vec3 reflection(vec3 p,vec3 normal,vec3 color,float strength){
        vec3 dir=reflect(normalize(p),normal);
        vec3 start=p+normal*.125;
        for(int i=1;i<=14;i++){
          float fi=float(i);
          vec3 q=start+dir*(.16*fi*fi+.19*fi);
          if(q.z>-.5) break;
          vec4 clip=projection*vec4(q,1.);
          vec2 uv=(clip.xy/clip.w)*.5+.5;
          vec2 edge=min(uv,1.-uv);
          float border=min(edge.x,edge.y);
          if(border<.002)break;
          float delta=atDepth(uv).z-q.z;
          if(delta>0.&&delta<.18+.182*fi){
            vec3 incoming=texture2D(colorBuffer,uv).rgb;
            float w=smoothstep(.002,.097,border)*(1.-smoothstep(8.,15.,fi));
            return mix(color,min(incoming,vec3(2.)),w*strength);
          }
        }
        return color;
      }
      void main(){
        vec4 raw=texture2D(colorBuffer,st);
        vec3 p=atDepth(st);
        vec3 N=cross(dFdx(p),dFdy(p));
        N*=inversesqrt(max(dot(N,N),1.e-16));
        vec3 result=raw.rgb;
        if(p.z> -310.){
          if(raw.a<.93) result=reflection(p,N,result,min(.225,1.-raw.a));
          result*=contact(p,N);
        }
        // Constrain the highlight halo to emissive surfaces and strong specular glints.
        for(int i=0;i<6;i++){
          float a=float(i)*2.39996;
          vec2 dv=vec2(cos(a),sin(a))*pixel*(1.+float(i)*1.44);
          vec3 high=texture2D(colorBuffer,st+dv).rgb;
          result+=.0085*clamp(high-1.14,0.,2.5);
        }
        float tone=dot(result,vec3(.2126,.7152,.0722));
        result*=mix(vec3(.953,.988,1.036),vec3(1.034,1.008,.966),smoothstep(.08,.68,tone));
        gl_FragColor=vec4(result,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const lens = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), material)
  quad.frustumCulled = false
  const post = new T.Scene()
  post.add(quad)
  return {
    compile(objects: T.Group, camera: T.PerspectiveCamera, scene: T.Scene) {
      // Three selects different shader variants for HDR and the display.
      web.setRenderTarget(film)
      try {
        web.compile(objects, camera, scene)
      } finally {
        web.setRenderTarget(null)
      }
      web.compile(post, lens)
    },
    render(scene: T.Scene, camera: T.PerspectiveCamera) {
      const { width, height } = web.domElement
      if (film.width !== width || film.height !== height) film.setSize(width, height)
      uniforms.pixel.value.set(1 / width, 1 / height)
      uniforms.projection.value.copy(camera.projectionMatrix)
      uniforms.unproject.value.copy(camera.projectionMatrixInverse)
      web.setRenderTarget(film)
      web.render(scene, camera)
      const counts = { ...web.info.render }
      web.setRenderTarget(null)
      web.render(post, lens)
      return counts
    },
    dispose() {
      quad.geometry.dispose()
      material.dispose()
      film.dispose()
      depth.dispose()
    },
  }
}
