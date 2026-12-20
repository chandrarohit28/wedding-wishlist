import { useEffect, useRef, useState } from 'react'
import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { inside } from '../floor'
import type { Room } from '../clearance'

function parquet() {
  const tile = document.createElement('canvas')
  tile.width = tile.height = 512
  const ctx = tile.getContext('2d')!
  ctx.fillStyle = '#795438'
  ctx.fillRect(0,0,512,512)
  for (let row=0; row<16; row++) {
    for (let col=-1; col<3; col++) {
      const x = col*256 + row%3*85
      ctx.fillStyle = 'hsl(32 40% ' + (48+Math.random()*11) + '%)'
      ctx.fillRect(x,row*32,255,31)
      for (let i=0; i<60; i++) {
        ctx.fillStyle = i%2 ? '#52280d12' : '#fff3d924'
        ctx.fillRect(x+Math.random()*120,row*32+Math.random()*31,Math.random()*130,1)
      }
    }
  }
  const map = new T.CanvasTexture(tile)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.repeat.set(.32,.32)
  map.colorSpace = T.SRGBColorSpace
  return map
}

// A backlit arched garden window, shared by every bay of the hall.
function gardenWindow() {
  const panel=document.createElement('canvas')
  panel.width=384
  panel.height=768
  const c=panel.getContext('2d')!
  c.fillStyle='#efe1c9'
  c.fillRect(0,0,384,768)
  c.beginPath()
  c.arc(192,192,182,Math.PI,2*Math.PI)
  c.lineTo(374,760)
  c.lineTo(10,760)
  c.closePath()
  c.strokeStyle='#ae8354'
  c.lineWidth=16
  c.stroke()
  c.clip()
  const sky=c.createLinearGradient(0,0,0,768)
  sky.addColorStop(0,'#ffd3a1')
  sky.addColorStop(.52,'#fffada')
  sky.addColorStop(1,'#93a070')
  c.fillStyle=sky
  c.fillRect(0,0,384,768)
  for(let i=0;i<1100;i++){
    const x=Math.random()*384
    c.fillStyle=['#55603466','#96a35255','#fff4ba66','#304f3355'][i%4]
    c.beginPath()
    c.arc(x,500+Math.random()*300-Math.abs(x-192)*.82,Math.random()*26,0,Math.PI*2)
    c.fill()
  }
  c.strokeStyle='#fff7e2'
  c.lineWidth=9
  c.beginPath()
  for(let i=1;i<6;i++) {
    c.moveTo(192,192)
    c.lineTo(192+185*Math.cos(i*Math.PI/6),192-185*Math.sin(i*Math.PI/6))
  }
  for(const x of [100,192,284]) {c.moveTo(x,192);c.lineTo(x,760)}
  for(const y of [192,382,572]) {c.moveTo(0,y);c.lineTo(384,y)}
  c.stroke()
  const texture=new T.CanvasTexture(panel)
  texture.colorSpace=T.SRGBColorSpace
  return texture
}

function build(room: Room, scene: T.Scene) {
  const { width, depth, outline } = room
  const material = (color:string, metalness=0,roughness=.7) =>
    new T.MeshStandardMaterial({color,metalness,roughness})
  const wood = material('#84502c'), brass = material('#c89043',.8,.24)
  const linen = material('#fff8e9'), porcelain = material('#fffafa',0,.21)
  const sage = material('#385538'), blush = material('#f4b7a3'), velvet = material('#603939')
  const glow = new T.MeshBasicMaterial({color:0xffe6a0})
  const cube = new T.BoxGeometry(), cylinder = new T.CylinderGeometry(.5,.5,1,48)
  const sphere = new T.SphereGeometry(.5,10,8)
  const garden=gardenWindow()
  const windowPane=new T.MeshBasicMaterial({map:garden,toneMapped:false})
  const plaster=material('#e5d0ac'), silk=material('#ab7970',.18,.48)
  const crystal=material('#e9ddd3',.55,.12)
  const map = parquet()
  const shape = new T.Shape(outline.map(p=>new T.Vector2(p.x,-p.y)))
  const floor = new T.Mesh(new T.ShapeGeometry(shape),new T.MeshStandardMaterial({map,roughness:.48}))
  floor.rotation.x = -Math.PI/2
  floor.receiveShadow = true
  scene.add(floor)

  // Batch repeated dishes, chair parts and flowers into instanced draw calls.
  const batches = new Map<string,{geo:T.BufferGeometry;mat:T.Material;matrices:T.Matrix4[]}>()
  let base = new T.Matrix4()
  function part(geo:T.BufferGeometry, mat:T.Material, x:number,y:number,z:number,w:number,h:number,d:number, rotation=0) {
    const key = geo.uuid + mat.uuid
    const batch = batches.get(key) ?? {geo,mat,matrices:[]}
    const m = new T.Matrix4().makeRotationY(rotation).scale(new T.Vector3(w,h,d)).setPosition(x,y,z)
    batch.matrices.push(m.premultiply(base))
    batches.set(key,batch)
  }
  outline.forEach((p,i)=>{
    const q=outline[(i+1)%outline.length], dx=q.x-p.x, dz=q.y-p.y
    const length=Math.hypot(dx,dz), angle=-Math.atan2(dz,dx)
    part(cube,wood,(p.x+q.x)/2,-.12,(p.y+q.y)/2,length,.26,.1,angle)
    part(cube,brass,(p.x+q.x)/2,.05,(p.y+q.y)/2,length,.08,.08,angle)
    if (length<2) return
    const mx=(p.x+q.x)/2, mz=(p.y+q.y)/2
    // Cut away the near sides, leaving sightlines into the venue.
    if (mz<depth*.25 || mx<width*.18) {
      const inward=inside(outline,{x:mx-.05*dz/length,y:mz+.05*dx/length})
      base.makeRotationY(angle+(inward?0:Math.PI)).setPosition(mx,0,mz)
      part(cube,plaster,0,1.9,-.11,length,3.8,.22)
      for (const y of [.15,.51,3.65,3.8]) {
        part(cube,linen,0,y,.02,length,.12,.17)
        part(cube,brass,0,y+.07,.11,length,.024,.028)
      }
      const bays=Math.ceil(length/3.3), bay=length/bays
      for(let j=0;j<bays;j++){
        const x=bay*(j+.5)-length/2
        part(cube,windowPane,x,2,.02,bay*.7,2.85,.04)
        part(cube,linen,x,.56,.11,bay*.78,.09,.26)
        for(const s of [-1,1]) for(let k=0;k<4;k++){
          part(cylinder,silk,x+s*(bay*.36+k*.07),1.81,.12+k%2*.04,.12,3.54,.12)
        }
        const col=x-bay/2
        part(cylinder,linen,col,1.9,.12,.23,3.6,.23)
        for(const y of [.26,3.45]) part(cylinder,brass,col,y,.12,.31,.095,.31)
        part(cylinder,brass,col,1.9,.26,.13,.32,.13)
        part(sphere,glow,col,2.15,.26,.21,.33,.21)
      }
      base.identity()
      return
    }
    part(cylinder,brass,p.x,1.42,p.y,.055,2.84,.055)
    const n=Math.ceil(length/.32)
    const strand = Array.from({length:n+1},(_,j)=>{
      const t=j/n
      return new T.Vector3(p.x+t*dx,2.88-.44*Math.sin(Math.PI*t),p.y+t*dz)
    })
    const wire=new T.BufferGeometry().setFromPoints(strand)
    scene.add(new T.Line(wire,new T.LineBasicMaterial({color:'#695037',transparent:true,opacity:.6})))
    for (let j=0;j<n;j++) {
      const t=j/n
      part(sphere,glow,p.x+t*dx,2.82-.44*Math.sin(Math.PI*t),p.y+t*dz,.065,.09,.065)
    }
  })
  for (const piece of room.pieces) {
    const {position:p, footprint:f, capacity} = piece
    base = new T.Matrix4().makeRotationY(-f.angle*Math.PI/180).setPosition(p.x,0,p.y)
    const w=f.width, d=f.depth, curved=f.shape==='round'||f.shape==='oval'
    const top=curved?cylinder:cube
    if (!capacity) {
      const flat=/dance|tanz|entrance|eingang/i.test(piece.name)
      const stage=/stage|bühne/i.test(piece.name)
      const height=flat ? .035 : stage ? .46 : 1.04
      part(top,stage?velvet:wood,0,height/2,0,w,height,d)
      part(top,flat?brass:stage?wood:linen,0,height,0,w,.04,d)
      if (/bar/i.test(piece.name)) {
        for(let i=0;i<Math.floor(w/.19);i++) {
          const x=(i+.5)*.19-w/2
          const bottle=i%3===0?velvet:sage
          part(cylinder,bottle,x,1.17,-d*.24,.09,.24,.09)
          part(cylinder,brass,x,1.35,-d*.24,.035,.12,.035)
          part(cylinder,linen,x,1.17,-d*.24,.092,.09,.092)
        }
        part(cube,brass,0,.23,d/2,w,.06,.025)
      }
      if (flat && !curved) {
        const nx=Math.ceil(w/.6), nz=Math.ceil(d/.6)
        for(let x=0;x<nx;x++) for(let z=0;z<nz;z++)
          part(cube,(x+z)%2?linen:wood,w*((x+.5)/nx-.5),height+.021,d*((z+.5)/nz-.5),w/nx,.006,d/nz)
      }
      continue
    }
    part(top,linen,0,.4,0,w,.72,d)
    part(top,porcelain,0,.76,0,w,.03,d)
    part(top,brass,0,.08,0,w+.01,.025,d+.01)
    const n=Math.min(60,capacity)
    for(let i=0;i<n;i++) {
      const a=2*Math.PI*i/n, x=Math.sin(a), z=Math.cos(a)
      // Space chairs evenly on the two long sides of banquet tables.
      const banquet=f.shape==='rectangle'
      const side=i<Math.ceil(n/2)?1:-1
      const rowCount=side===1?Math.ceil(n/2):Math.floor(n/2)
      const along=((side===1?i:n-1-i)+.5)/rowCount-.5
      const normal=curved?Math.atan2(x/w,z/d):banquet?(side===1?0:Math.PI):Math.floor(i*4/n)*Math.PI/2
      const edge=Math.floor(i*4/n)
      const start=Math.ceil(edge*n/4)
      const offset=(i-start+.5)/(Math.ceil((edge+1)*n/4)-start)-.5
      const px=w*(curved?x/2:banquet?along:Math.sin(normal)/2+offset*Math.cos(normal))
      const pz=d*(curved?z/2:banquet?side/2:Math.cos(normal)/2-offset*Math.sin(normal))
      const u=Math.sin(normal),v=Math.cos(normal)
      const cx=px+.25*u,cz=pz+.25*v
      for(const side of [-1,1]) for(const back of [-1,1]) {
        const height=back>0?.9:.45
        part(cylinder,brass,cx+.18*(side*v+back*u),height/2,cz+.18*(back*v-side*u),.031,height,.031)
      }
      part(cube,linen,cx,.45,cz,.43,.09,.43,normal)
      part(cube,brass,cx+.18*u,.87,cz+.18*v,.42,.045,.04,normal)
      part(cube,wood,cx+.18*u,.75,cz+.18*v,.37,.11,.025,normal)
      part(cylinder,brass,px-.2*u,.79,pz-.2*v,.31,.016,.31)
      part(cylinder,porcelain,px-.2*u,.81,pz-.2*v,.27,.025,.27)
      part(cube,sage,px-.2*u,.832,pz-.2*v,.09,.014,.21,normal)
      for (const s of [-1,1]) part(cube,brass,px-.2*u+s*.18*v,.8,pz-.2*v-s*.18*u,.022,.01,.21,normal)
      const gx=px-.35*u+.15*v,gz=pz-.35*v-.15*u
      part(cylinder,crystal,gx,.85,gz,.012,.14,.012)
      part(sphere,crystal,gx,.94,gz,.09,.115,.09)
    }
    part(cylinder,brass,0,.91,0,.2,.29,.2)
    for(let j=0;j<28;j++) {
      const a=j*2.4,r=.24*Math.sqrt(j/28)
      part(sphere,j%4===0?sage:j%3===0?blush:linen,r*Math.sin(a),1.2-r*.55,r*Math.cos(a),.145,.14,.145)
    }
    for (const side of [-1,1]) {
      part(cylinder,brass,side*.33,.95,0,.042,.36,.042)
      part(cylinder,linen,side*.33,1.19,0,.045,.19,.045)
      part(sphere,glow,side*.33,1.32,0,.035,.075,.035)
    }
  }
  for(const {geo,mat,matrices} of batches.values()){
    const mesh=new T.InstancedMesh(geo,mat,matrices.length)
    matrices.forEach((m,i)=>mesh.setMatrixAt(i,m))
    mesh.castShadow=mat!==glow
    mesh.receiveShadow=true
    scene.add(mesh)
  }
  const sun=new T.DirectionalLight(0xffe1b0,2.4)
  const span=Math.max(width,depth)
  sun.target.position.set(width/2,0,depth/2)
  sun.position.set(-span,span*2,depth*.7)
  sun.castShadow=true
  sun.shadow.mapSize.set(2048,2048)
  Object.assign(sun.shadow.camera,{left:-span,right:span,top:span,bottom:-span,far:span*5})
  sun.shadow.normalBias=.018
  scene.add(sun,sun.target,new T.HemisphereLight(0xfff1de,0xc69b72,1.2))
  return () => {
    sun.shadow.dispose()
    map.dispose()
    floor.geometry.dispose()
    floor.material.dispose()
    for (const m of [garden,windowPane,plaster,silk,crystal,wood,brass,linen,porcelain,sage,blush,velvet,glow,cube,cylinder,sphere]) m.dispose()
    scene.traverse(m=>{
      if(m instanceof T.InstancedMesh) m.dispose()
      if(m instanceof T.Line) {
        m.geometry.dispose()
        m.material.dispose()
      }
    })
  }
}

export default function Room3D({ room, de }: {room:Room; de:boolean}) {
  const host=useRef<HTMLDivElement>(null)
  const [failed,setFailed]=useState(false)
  const preset=useRef<(guest:boolean)=>void>(()=>{})
  useEffect(()=>{
    const el=host.current!
    let renderer:T.WebGLRenderer
    try { renderer=new T.WebGLRenderer({antialias:true}) }
    catch { setFailed(true); return }
    const scene=new T.Scene()
    scene.background=new T.Color('#eee5d9')
    renderer.setPixelRatio(Math.min(2,window.devicePixelRatio))
    renderer.shadowMap.enabled=true
    renderer.shadowMap.type=T.PCFShadowMap
    renderer.toneMapping=T.ACESFilmicToneMapping
    renderer.toneMappingExposure=.79
    const pmrem=new T.PMREMGenerator(renderer)
    const env=new RoomEnvironment()
    const texture=pmrem.fromScene(env)
    env.dispose()
    pmrem.dispose()
    scene.environment=texture.texture
    scene.environmentIntensity=.35
    const dispose=build(room,scene)
    renderer.shadowMap.autoUpdate=false
    renderer.shadowMap.needsUpdate=true
    const camera=new T.PerspectiveCamera(42,1,.05,1500)
    const controls=new OrbitControls(camera,renderer.domElement)
    const span=Math.max(room.width,room.depth)
    controls.target.set(room.width/2,.45,room.depth/2)
    controls.maxPolarAngle=Math.PI*.48
    controls.maxDistance=Math.max(span*8,24)
    controls.minDistance=1
    el.appendChild(renderer.domElement)
    function draw(){renderer.render(scene,camera)}
    preset.current=guest=>{
      controls.target.set(room.width/2,guest?1.15:.45,room.depth/2)
      if(guest) {
        // Find an open viewpoint inside the actual outline, including L and U rooms.
        let best=Infinity
        for(let i=1;i<20;i++) for(let j=1;j<20;j++){
          const x=room.width*i/20, y=room.depth*j/20
          const score=Math.hypot(i-11,19-j)
          if(score>=best || !inside(room.outline,{x,y})) continue
          if(room.pieces.some(p=>Math.hypot(x-p.position.x,y-p.position.y)<Math.hypot(p.footprint.width,p.footprint.depth)/2+.35)) continue
          camera.position.set(x,1.65,y)
          best=score
        }
        if(!Number.isFinite(best)) camera.position.set(room.width/2,1.65,room.depth)
      } else {
        const back=new T.Vector3(.5,.98,.98).normalize()
        const right=new T.Vector3().crossVectors(camera.up,back).normalize()
        const up=new T.Vector3().crossVectors(back,right)
        const slope=Math.tan(T.MathUtils.degToRad(camera.fov/2))
        let distance=1
        for(const p of room.outline) for(const height of [0,3.9]){
          const v=new T.Vector3(p.x,height,p.y).sub(controls.target)
          const extent=Math.max(Math.abs(v.dot(right))/camera.aspect,Math.abs(v.dot(up)))
          distance=Math.max(distance,v.dot(back)+extent*1.07/slope)
        }
        camera.position.copy(controls.target).addScaledVector(back,distance)
      }
      controls.update()
      draw()
    }
    const observer=new ResizeObserver(()=>{
      if (!el.clientWidth || !el.clientHeight) return
      renderer.setSize(el.clientWidth,el.clientHeight)
      camera.aspect=el.clientWidth/el.clientHeight
      camera.updateProjectionMatrix()
      preset.current(false)
    })
    observer.observe(el)
    controls.addEventListener('change',draw)
    return ()=>{
      observer.disconnect()
      controls.dispose()
      dispose()
      texture.dispose()
      renderer.dispose()
      renderer.domElement.remove()
    }
  },[room])
  return <>
    <div className="venue-render" ref={host}>
      {failed && <p role="alert">{de?'WebGL nicht verfügbar. Bitte 2D wählen.':'WebGL unavailable. Please use 2D.'}</p>}
    </div>
    <button className="btn sm" onClick={()=>preset.current(true)}>{de?'Gästeperspektive':'Guest view'}</button>
    <button className="btn sm" onClick={()=>preset.current(false)}>{de?'Ansicht zurücksetzen':'Reset camera'}</button>
  </>
}
