import{$ as e,At as t,Ct as n,D as r,E as i,Et as a,Ht as o,Jt as s,Kt as c,M as l,O as u,Ot as d,R as f,Rt as p,S as m,St as h,T as g,Tt as ee,Ut as te,Vt as ne,W as _,Z as re,Zt as v,_ as y,_t as ie,b as ae,d as oe,dt as se,et as b,g as x,gt as ce,h as le,ht as ue,i as de,jt as S,k as fe,l as C,m as pe,n as me,nt as w,p as he,pt as ge,q as _e,qt as T,r as ve,rt as E,t as ye,tt as be,u as xe,ut as Se,v as D,x as Ce}from"./RoomEnvironment-Bty_JQ64.js";import{c as we,o as Te,s as Ee,t as De}from"./sonido-B9IqAYb1.js";var O={name:`CopyShader`,uniforms:{tDiffuse:{value:null},opacity:{value:1}},vertexShader:`

		varying vec2 vUv;

		void main() {

			vUv = uv;
			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

		}`,fragmentShader:`

		uniform float opacity;

		uniform sampler2D tDiffuse;

		varying vec2 vUv;

		void main() {

			vec4 texel = texture2D( tDiffuse, vUv );
			gl_FragColor = opacity * texel;


		}`},k=class{constructor(){this.isPass=!0,this.enabled=!0,this.needsSwap=!0,this.clear=!1,this.renderToScreen=!1}setSize(){}render(){console.error(`THREE.Pass: .render() must be implemented in derived pass.`)}dispose(){}},A=new se(-1,1,1,-1,0,1),j=new class extends xe{constructor(){super(),this.setAttribute(`position`,new g([-1,3,0,-1,-1,0,3,-1,0],3)),this.setAttribute(`uv`,new g([0,2,0,0,2,0],2))}},M=class{constructor(e){this._mesh=new b(j,e)}dispose(){this._mesh.geometry.dispose()}render(e){e.render(this._mesh,A)}get material(){return this._mesh.material}set material(e){this._mesh.material=e}},Oe=class extends k{constructor(e,t=`tDiffuse`){super(),this.textureID=t,this.uniforms=null,this.material=null,e instanceof S?(this.uniforms=e.uniforms,this.material=e):e&&(this.uniforms=c.clone(e.uniforms),this.material=new S({name:e.name===void 0?`unspecified`:e.name,defines:Object.assign({},e.defines),uniforms:this.uniforms,vertexShader:e.vertexShader,fragmentShader:e.fragmentShader})),this._fsQuad=new M(this.material)}render(e,t,n){this.uniforms[this.textureID]&&(this.uniforms[this.textureID].value=n.texture),this._fsQuad.material=this.material,this.renderToScreen?(e.setRenderTarget(null),this._fsQuad.render(e)):(e.setRenderTarget(t),this.clear&&e.clear(e.autoClearColor,e.autoClearDepth,e.autoClearStencil),this._fsQuad.render(e))}dispose(){this.material.dispose(),this._fsQuad.dispose()}},ke=class extends k{constructor(e,t){super(),this.scene=e,this.camera=t,this.clear=!0,this.needsSwap=!1,this.inverse=!1}render(e,t,n){let r=e.getContext(),i=e.state;i.buffers.color.setMask(!1),i.buffers.depth.setMask(!1),i.buffers.color.setLocked(!0),i.buffers.depth.setLocked(!0);let a,o;this.inverse?(a=0,o=1):(a=1,o=0),i.buffers.stencil.setTest(!0),i.buffers.stencil.setOp(r.REPLACE,r.REPLACE,r.REPLACE),i.buffers.stencil.setFunc(r.ALWAYS,a,4294967295),i.buffers.stencil.setClear(o),i.buffers.stencil.setLocked(!0),e.setRenderTarget(n),this.clear&&e.clear(),e.render(this.scene,this.camera),e.setRenderTarget(t),this.clear&&e.clear(),e.render(this.scene,this.camera),i.buffers.color.setLocked(!1),i.buffers.depth.setLocked(!1),i.buffers.color.setMask(!0),i.buffers.depth.setMask(!0),i.buffers.stencil.setLocked(!1),i.buffers.stencil.setFunc(r.EQUAL,1,4294967295),i.buffers.stencil.setOp(r.KEEP,r.KEEP,r.KEEP),i.buffers.stencil.setLocked(!0)}},N=class extends k{constructor(){super(),this.needsSwap=!1}render(e){e.state.buffers.stencil.setLocked(!1),e.state.buffers.stencil.setTest(!1)}},Ae=class{constructor(e,t){if(this.renderer=e,this._pixelRatio=e.getPixelRatio(),t===void 0){let n=e.getSize(new T);this._width=n.width,this._height=n.height,t=new v(this._width*this._pixelRatio,this._height*this._pixelRatio,{type:u}),t.texture.name=`EffectComposer.rt1`}else this._width=t.width,this._height=t.height;this.renderTarget1=t,this.renderTarget2=t.clone(),this.renderTarget2.texture.name=`EffectComposer.rt2`,this.writeBuffer=this.renderTarget1,this.readBuffer=this.renderTarget2,this.renderToScreen=!0,this.passes=[],this.copyPass=new Oe(O),this.copyPass.material.blending=0,this.timer=new o}swapBuffers(){let e=this.readBuffer;this.readBuffer=this.writeBuffer,this.writeBuffer=e}addPass(e){this.passes.push(e),e.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}insertPass(e,t){this.passes.splice(t,0,e),e.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}removePass(e){let t=this.passes.indexOf(e);t!==-1&&this.passes.splice(t,1)}isLastEnabledPass(e){for(let t=e+1;t<this.passes.length;t++)if(this.passes[t].enabled)return!1;return!0}render(e){this.timer.update(),e===void 0&&(e=this.timer.getDelta());let t=this.renderer.getRenderTarget(),n=!1;for(let t=0,r=this.passes.length;t<r;t++){let r=this.passes[t];if(r.enabled!==!1){if(r.renderToScreen=this.renderToScreen&&this.isLastEnabledPass(t),r.render(this.renderer,this.writeBuffer,this.readBuffer,e,n),r.needsSwap){if(n){let t=this.renderer.getContext(),n=this.renderer.state.buffers.stencil;n.setFunc(t.NOTEQUAL,1,4294967295),this.copyPass.render(this.renderer,this.writeBuffer,this.readBuffer,e),n.setFunc(t.EQUAL,1,4294967295)}this.swapBuffers()}ke!==void 0&&(r instanceof ke?n=!0:r instanceof N&&(n=!1))}}this.renderer.setRenderTarget(t)}reset(e){if(e===void 0){let t=this.renderer.getSize(new T);this._pixelRatio=this.renderer.getPixelRatio(),this._width=t.width,this._height=t.height,e=this.renderTarget1.clone(),e.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}this.renderTarget1.dispose(),this.renderTarget2.dispose(),this.renderTarget1=e,this.renderTarget2=e.clone(),this.writeBuffer=this.renderTarget1,this.readBuffer=this.renderTarget2}setSize(e,t){this._width=e,this._height=t;let n=this._width*this._pixelRatio,r=this._height*this._pixelRatio;this.renderTarget1.setSize(n,r),this.renderTarget2.setSize(n,r);for(let e=0;e<this.passes.length;e++)this.passes[e].setSize(n,r)}setPixelRatio(e){this._pixelRatio=e,this.setSize(this._width,this._height)}dispose(){this.renderTarget1.dispose(),this.renderTarget2.dispose(),this.copyPass.dispose()}},je=class extends k{constructor(e,t,n=null,r=null,i=null){super(),this.scene=e,this.camera=t,this.overrideMaterial=n,this.clearColor=r,this.clearAlpha=i,this.clear=!0,this.clearDepth=!1,this.needsSwap=!1,this.isRenderPass=!0,this._oldClearColor=new x}render(e,t,n){let r=e.autoClear;e.autoClear=!1;let i,a;this.overrideMaterial!==null&&(a=this.scene.overrideMaterial,this.scene.overrideMaterial=this.overrideMaterial),this.clearColor!==null&&(e.getClearColor(this._oldClearColor),e.setClearColor(this.clearColor,e.getClearAlpha())),this.clearAlpha!==null&&(i=e.getClearAlpha(),e.setClearAlpha(this.clearAlpha)),this.clearDepth==1&&e.clearDepth(),e.setRenderTarget(this.renderToScreen?null:n),this.clear===!0&&e.clear(e.autoClearColor,e.autoClearDepth,e.autoClearStencil),e.render(this.scene,this.camera),this.clearColor!==null&&e.setClearColor(this._oldClearColor),this.clearAlpha!==null&&e.setClearAlpha(i),this.overrideMaterial!==null&&(this.scene.overrideMaterial=a),e.autoClear=r}},Me={name:`LuminosityHighPassShader`,uniforms:{tDiffuse:{value:null},luminosityThreshold:{value:1},smoothWidth:{value:1},defaultColor:{value:new x(0)},defaultOpacity:{value:0}},vertexShader:`

		varying vec2 vUv;

		void main() {

			vUv = uv;

			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

		}`,fragmentShader:`

		uniform sampler2D tDiffuse;
		uniform vec3 defaultColor;
		uniform float defaultOpacity;
		uniform float luminosityThreshold;
		uniform float smoothWidth;

		varying vec2 vUv;

		void main() {

			vec4 texel = texture2D( tDiffuse, vUv );

			float v = luminance( texel.xyz );

			vec4 outputColor = vec4( defaultColor.rgb, defaultOpacity );

			float alpha = smoothstep( luminosityThreshold, luminosityThreshold + smoothWidth, v );

			gl_FragColor = mix( outputColor, texel, alpha );

		}`},Ne=class e extends k{constructor(e,t=1,n,r){super(),this.strength=t,this.radius=n,this.threshold=r,this.resolution=e===void 0?new T(256,256):new T(e.x,e.y),this.clearColor=new x(0,0,0),this.needsSwap=!1,this.renderTargetsHorizontal=[],this.renderTargetsVertical=[],this.nMips=5;let i=Math.round(this.resolution.x/2),a=Math.round(this.resolution.y/2);this.renderTargetBright=new v(i,a,{type:u,depthBuffer:!1}),this.renderTargetBright.texture.name=`UnrealBloomPass.bright`,this.renderTargetBright.texture.generateMipmaps=!1;for(let e=0;e<this.nMips;e++){let t=new v(i,a,{type:u,depthBuffer:!1});t.texture.name=`UnrealBloomPass.h`+e,t.texture.generateMipmaps=!1,this.renderTargetsHorizontal.push(t);let n=new v(i,a,{type:u,depthBuffer:!1});n.texture.name=`UnrealBloomPass.v`+e,n.texture.generateMipmaps=!1,this.renderTargetsVertical.push(n),i=Math.round(i/2),a=Math.round(a/2)}let o=Me;this.highPassUniforms=c.clone(o.uniforms),this.highPassUniforms.luminosityThreshold.value=r,this.highPassUniforms.smoothWidth.value=.01,this.materialHighPassFilter=new S({uniforms:this.highPassUniforms,vertexShader:o.vertexShader,fragmentShader:o.fragmentShader}),this.separableBlurMaterials=[];let l=[6,10,14,18,22];i=Math.round(this.resolution.x/2),a=Math.round(this.resolution.y/2);for(let e=0;e<this.nMips;e++)this.separableBlurMaterials.push(this._getSeparableBlurMaterial(l[e])),this.separableBlurMaterials[e].uniforms.invSize.value=new T(1/i,1/a),i=Math.round(i/2),a=Math.round(a/2);this.compositeMaterial=this._getCompositeMaterial(this.nMips),this.compositeMaterial.uniforms.blurTexture1.value=this.renderTargetsVertical[0].texture,this.compositeMaterial.uniforms.blurTexture2.value=this.renderTargetsVertical[1].texture,this.compositeMaterial.uniforms.blurTexture3.value=this.renderTargetsVertical[2].texture,this.compositeMaterial.uniforms.blurTexture4.value=this.renderTargetsVertical[3].texture,this.compositeMaterial.uniforms.blurTexture5.value=this.renderTargetsVertical[4].texture,this.compositeMaterial.uniforms.bloomStrength.value=t,this.compositeMaterial.uniforms.bloomRadius.value=.1;let d=[1,.8,.6,.4,.2];this.compositeMaterial.uniforms.bloomFactors.value=d,this.bloomTintColors=[new s(1,1,1),new s(1,1,1),new s(1,1,1),new s(1,1,1),new s(1,1,1)],this.compositeMaterial.uniforms.bloomTintColors.value=this.bloomTintColors,this.copyUniforms=c.clone(O.uniforms),this.blendMaterial=new S({uniforms:this.copyUniforms,vertexShader:O.vertexShader,fragmentShader:O.fragmentShader,premultipliedAlpha:!0,blending:2,depthTest:!1,depthWrite:!1,transparent:!0}),this._oldClearColor=new x,this._oldClearAlpha=1,this._basic=new be,this._fsQuad=new M(null)}dispose(){for(let e=0;e<this.renderTargetsHorizontal.length;e++)this.renderTargetsHorizontal[e].dispose();for(let e=0;e<this.renderTargetsVertical.length;e++)this.renderTargetsVertical[e].dispose();this.renderTargetBright.dispose();for(let e=0;e<this.separableBlurMaterials.length;e++)this.separableBlurMaterials[e].dispose();this.compositeMaterial.dispose(),this.blendMaterial.dispose(),this._basic.dispose(),this._fsQuad.dispose()}setSize(e,t){let n=Math.round(e/2),r=Math.round(t/2);this.renderTargetBright.setSize(n,r);for(let e=0;e<this.nMips;e++)this.renderTargetsHorizontal[e].setSize(n,r),this.renderTargetsVertical[e].setSize(n,r),this.separableBlurMaterials[e].uniforms.invSize.value=new T(1/n,1/r),n=Math.round(n/2),r=Math.round(r/2)}render(t,n,r,i,a){t.getClearColor(this._oldClearColor),this._oldClearAlpha=t.getClearAlpha();let o=t.autoClear;t.autoClear=!1,t.setClearColor(this.clearColor,0),a&&t.state.buffers.stencil.setTest(!1),this.renderToScreen&&(this._fsQuad.material=this._basic,this._basic.map=r.texture,t.setRenderTarget(null),t.clear(),this._fsQuad.render(t)),this.highPassUniforms.tDiffuse.value=r.texture,this.highPassUniforms.luminosityThreshold.value=this.threshold,this._fsQuad.material=this.materialHighPassFilter,t.setRenderTarget(this.renderTargetBright),t.clear(),this._fsQuad.render(t);let s=this.renderTargetBright;for(let n=0;n<this.nMips;n++)this._fsQuad.material=this.separableBlurMaterials[n],this.separableBlurMaterials[n].uniforms.colorTexture.value=s.texture,this.separableBlurMaterials[n].uniforms.direction.value=e.BlurDirectionX,t.setRenderTarget(this.renderTargetsHorizontal[n]),t.clear(),this._fsQuad.render(t),this.separableBlurMaterials[n].uniforms.colorTexture.value=this.renderTargetsHorizontal[n].texture,this.separableBlurMaterials[n].uniforms.direction.value=e.BlurDirectionY,t.setRenderTarget(this.renderTargetsVertical[n]),t.clear(),this._fsQuad.render(t),s=this.renderTargetsVertical[n];this._fsQuad.material=this.compositeMaterial,this.compositeMaterial.uniforms.bloomStrength.value=this.strength,this.compositeMaterial.uniforms.bloomRadius.value=this.radius,this.compositeMaterial.uniforms.bloomTintColors.value=this.bloomTintColors,t.setRenderTarget(this.renderTargetsHorizontal[0]),t.clear(),this._fsQuad.render(t),this._fsQuad.material=this.blendMaterial,this.copyUniforms.tDiffuse.value=this.renderTargetsHorizontal[0].texture,a&&t.state.buffers.stencil.setTest(!0),this.renderToScreen?(t.setRenderTarget(null),this._fsQuad.render(t)):(t.setRenderTarget(r),this._fsQuad.render(t)),t.setClearColor(this._oldClearColor,this._oldClearAlpha),t.autoClear=o}_getSeparableBlurMaterial(e){let t=[],n=e/3;for(let r=0;r<e;r++)t.push(.39894*Math.exp(-.5*r*r/(n*n))/n);let r=[],i=[];for(let n=1;n<e;n+=2){let a=t[n],o=n+1<e?t[n+1]:0,s=a+o;r.push((n*a+(n+1)*o)/s),i.push(s)}return new S({defines:{KERNEL_PAIRS:r.length},uniforms:{colorTexture:{value:null},invSize:{value:new T(.5,.5)},direction:{value:new T(.5,.5)},centerWeight:{value:t[0]},gaussianOffsets:{value:r},gaussianWeights:{value:i}},vertexShader:`

				varying vec2 vUv;

				void main() {

					vUv = uv;
					gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

				}`,fragmentShader:`

				#include <common>

				varying vec2 vUv;

				uniform sampler2D colorTexture;
				uniform vec2 invSize;
				uniform vec2 direction;
				uniform float centerWeight;
				uniform float gaussianOffsets[KERNEL_PAIRS];
				uniform float gaussianWeights[KERNEL_PAIRS];

				void main() {

					vec3 diffuseSum = texture2D( colorTexture, vUv ).rgb * centerWeight;

					for ( int i = 0; i < KERNEL_PAIRS; i ++ ) {

						vec2 uvOffset = direction * invSize * gaussianOffsets[ i ];
						vec3 sample1 = texture2D( colorTexture, vUv + uvOffset ).rgb;
						vec3 sample2 = texture2D( colorTexture, vUv - uvOffset ).rgb;
						diffuseSum += ( sample1 + sample2 ) * gaussianWeights[ i ];

					}

					gl_FragColor = vec4( diffuseSum, 1.0 );

				}`})}_getCompositeMaterial(e){return new S({defines:{NUM_MIPS:e},uniforms:{blurTexture1:{value:null},blurTexture2:{value:null},blurTexture3:{value:null},blurTexture4:{value:null},blurTexture5:{value:null},bloomStrength:{value:1},bloomFactors:{value:null},bloomTintColors:{value:null},bloomRadius:{value:0}},vertexShader:`

				varying vec2 vUv;

				void main() {

					vUv = uv;
					gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

				}`,fragmentShader:`

				varying vec2 vUv;

				uniform sampler2D blurTexture1;
				uniform sampler2D blurTexture2;
				uniform sampler2D blurTexture3;
				uniform sampler2D blurTexture4;
				uniform sampler2D blurTexture5;
				uniform float bloomStrength;
				uniform float bloomRadius;
				uniform float bloomFactors[NUM_MIPS];
				uniform vec3 bloomTintColors[NUM_MIPS];

				float lerpBloomFactor( const in float factor ) {

					float mirrorFactor = 1.2 - factor;
					return mix( factor, mirrorFactor, bloomRadius );

				}

				void main() {

					// 3.0 for backwards compatibility with previous alpha-based intensity
					vec3 bloom = 3.0 * bloomStrength * (
						lerpBloomFactor( bloomFactors[ 0 ] ) * bloomTintColors[ 0 ] * texture2D( blurTexture1, vUv ).rgb +
						lerpBloomFactor( bloomFactors[ 1 ] ) * bloomTintColors[ 1 ] * texture2D( blurTexture2, vUv ).rgb +
						lerpBloomFactor( bloomFactors[ 2 ] ) * bloomTintColors[ 2 ] * texture2D( blurTexture3, vUv ).rgb +
						lerpBloomFactor( bloomFactors[ 3 ] ) * bloomTintColors[ 3 ] * texture2D( blurTexture4, vUv ).rgb +
						lerpBloomFactor( bloomFactors[ 4 ] ) * bloomTintColors[ 4 ] * texture2D( blurTexture5, vUv ).rgb
					);

					float bloomAlpha = max( bloom.r, max( bloom.g, bloom.b ) );
					gl_FragColor = vec4( bloom, bloomAlpha );

				}`})}};Ne.BlurDirectionX=new T(1,0),Ne.BlurDirectionY=new T(0,1);var P={name:`OutputShader`,uniforms:{tDiffuse:{value:null},toneMappingExposure:{value:1}},vertexShader:`
		precision highp float;

		uniform mat4 modelViewMatrix;
		uniform mat4 projectionMatrix;

		attribute vec3 position;
		attribute vec2 uv;

		varying vec2 vUv;

		void main() {

			vUv = uv;
			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

		}`,fragmentShader:`

		precision highp float;

		uniform sampler2D tDiffuse;

		#include <tonemapping_pars_fragment>
		#include <colorspace_pars_fragment>

		varying vec2 vUv;

		void main() {

			gl_FragColor = texture2D( tDiffuse, vUv );

			// tone mapping

			#ifdef LINEAR_TONE_MAPPING

				gl_FragColor.rgb = LinearToneMapping( gl_FragColor.rgb );

			#elif defined( REINHARD_TONE_MAPPING )

				gl_FragColor.rgb = ReinhardToneMapping( gl_FragColor.rgb );

			#elif defined( CINEON_TONE_MAPPING )

				gl_FragColor.rgb = CineonToneMapping( gl_FragColor.rgb );

			#elif defined( ACES_FILMIC_TONE_MAPPING )

				gl_FragColor.rgb = ACESFilmicToneMapping( gl_FragColor.rgb );

			#elif defined( AGX_TONE_MAPPING )

				gl_FragColor.rgb = AgXToneMapping( gl_FragColor.rgb );

			#elif defined( NEUTRAL_TONE_MAPPING )

				gl_FragColor.rgb = NeutralToneMapping( gl_FragColor.rgb );

			#elif defined( CUSTOM_TONE_MAPPING )

				gl_FragColor.rgb = CustomToneMapping( gl_FragColor.rgb );

			#endif

			// color space

			#ifdef SRGB_TRANSFER

				gl_FragColor = sRGBTransferOETF( gl_FragColor );

			#endif

		}`},Pe=class extends k{constructor(){super(),this.isOutputPass=!0,this.uniforms=c.clone(P.uniforms),this.material=new n({name:P.name,uniforms:this.uniforms,vertexShader:P.vertexShader,fragmentShader:P.fragmentShader}),this._fsQuad=new M(this.material),this._outputColorSpace=null,this._toneMapping=null}render(e,t,n){this.uniforms.tDiffuse.value=n.texture,this.uniforms.toneMappingExposure.value=e.toneMappingExposure,(this._outputColorSpace!==e.outputColorSpace||this._toneMapping!==e.toneMapping)&&(this._outputColorSpace=e.outputColorSpace,this._toneMapping=e.toneMapping,this.material.defines={},y.getTransfer(this._outputColorSpace)===`srgb`&&(this.material.defines.SRGB_TRANSFER=``),this._toneMapping===1?this.material.defines.LINEAR_TONE_MAPPING=``:this._toneMapping===2?this.material.defines.REINHARD_TONE_MAPPING=``:this._toneMapping===3?this.material.defines.CINEON_TONE_MAPPING=``:this._toneMapping===4?this.material.defines.ACES_FILMIC_TONE_MAPPING=``:this._toneMapping===6?this.material.defines.AGX_TONE_MAPPING=``:this._toneMapping===7?this.material.defines.NEUTRAL_TONE_MAPPING=``:this._toneMapping===5&&(this.material.defines.CUSTOM_TONE_MAPPING=``),this.material.needsUpdate=!0),this.renderToScreen===!0?(e.setRenderTarget(null),this._fsQuad.render(e)):(e.setRenderTarget(t),this.clear&&e.clear(e.autoClearColor,e.autoClearDepth,e.autoClearStencil),this._fsQuad.render(e))}dispose(){this.material.dispose(),this._fsQuad.dispose()}},Fe=95,F=120,Ie=70,Le=[`#d62839`,`#1f9d55`,`#f2f0ea`,`#1f9d55`,`#d62839`,`#f2f0ea`,`#d62839`],I=e=>e<=.04045?e/12.92:((e+.055)/1.055)**2.4,Re=(e,t,n)=>{let r=Math.min(1,Math.max(0,(n-e)/(t-e)));return r*r*(3-2*r)};async function ze(e,t){let n=new Image;n.src=e,await n.decode();let r=t,a=t/2,o=document.createElement(`canvas`);o.width=r,o.height=a;let s=o.getContext(`2d`,{willReadFrequently:!0});s.drawImage(n,0,0,r,a);let c=s.getImageData(0,0,r,a).data,l=new Float32Array(r*a*4);for(let e=0;e<a;e++)for(let t=0;t<r;t++){let n=(e*r+t)*4,i=((a-1-e)*r+t)*4,o=I(c[n]/255),s=I(c[n+1]/255),u=I(c[n+2]/255),d=1+11*Re(.72,1,Math.max(c[n],c[n+1],c[n+2])/255)**2;l[i]=o*d,l[i+1]=s*d,l[i+2]=u*d,l[i+3]=1}let u=new Ce(l,r,a,h,i);return u.mapping=303,u.colorSpace=_e,u.magFilter=_,u.minFilter=_,u.generateMipmaps=!1,u.needsUpdate=!0,u}function Be(e=256){let t=new Float32Array(e*e);for(let[n,r]of[[32,.5],[16,.28],[8,.14],[4,.08]]){let i=e/n+1,a=Array.from({length:i*i},()=>Math.random());for(let o=0;o<e;o++)for(let s=0;s<e;s++){let c=s/n,l=o/n,u=Math.floor(c),d=Math.floor(l),f=c-u,p=l-d,m=f*f*(3-2*f),h=p*p*(3-2*p),g=(e,t)=>a[t%(i-1)*i+e%(i-1)],ee=g(u,d)*(1-m)+g(u+1,d)*m,te=g(u,d+1)*(1-m)+g(u+1,d+1)*m;t[o*e+s]+=(ee*(1-h)+te*h)*r}}let n=document.createElement(`canvas`);n.width=n.height=e;let r=n.getContext(`2d`),i=r.createImageData(e,e);for(let n=0;n<e;n++)for(let r=0;r<e;r++){let a=(n,r)=>t[(r+e)%e*e+(n+e)%e],o=(a(r-1,n)-a(r+1,n))*9,s=(a(r,n-1)-a(r,n+1))*9,c=Math.hypot(o,s,1);o/=c,s/=c;let l=(n*e+r)*4;i.data[l]=(o*.5+.5)*255,i.data[l+1]=(s*.5+.5)*255,i.data[l+2]=(1/c*.5+.5)*255,i.data[l+3]=255}r.putImageData(i,0,0);let o=new oe(n);return o.wrapS=o.wrapT=a,o.repeat.set(6,6),o}function Ve(){let e=document.createElement(`canvas`);e.width=e.height=256;let t=e.getContext(`2d`),n=(e,n)=>{t.save(),t.translate(e%2*128+64,Math.floor(e/2)*128+64),n(),t.restore()};n(0,()=>{for(let e=0;e<7;e++){let e=Math.random()*6.28,n=Math.random()*18,r=14+Math.random()*14,i=Math.cos(e)*n,a=Math.sin(e)*n,o=t.createRadialGradient(i,a,0,i,a,r);o.addColorStop(0,`rgba(255,255,255,.95)`),o.addColorStop(.55,`rgba(250,252,255,.55)`),o.addColorStop(1,`rgba(255,255,255,0)`),t.fillStyle=o,t.beginPath(),t.arc(i,a,r,0,6.29),t.fill()}}),n(1,()=>{t.strokeStyle=`rgba(255,255,255,.95)`,t.lineCap=`round`,t.shadowColor=`rgba(200,230,255,.9)`,t.shadowBlur=6,t.lineWidth=4.5;for(let e=0;e<6;e++){t.save(),t.rotate(e*Math.PI/3),t.beginPath(),t.moveTo(0,0),t.lineTo(0,-50);for(let e of[20,33]){let n=16-e*.25;t.moveTo(0,-e),t.lineTo(-n,-e-n),t.moveTo(0,-e),t.lineTo(n,-e-n)}t.stroke(),t.restore()}}),n(2,()=>{let e=[];for(let t=0;t<7;t++){let n=t/7*6.28+Math.random()*.5,r=30+Math.random()*22;e.push([Math.cos(n)*r,Math.sin(n)*r*.85])}t.beginPath(),e.forEach(([e,n],r)=>r?t.lineTo(e,n):t.moveTo(e,n)),t.closePath();let n=t.createLinearGradient(-40,-40,40,40);n.addColorStop(0,`#ffffff`),n.addColorStop(1,`#dfe6ef`),t.fillStyle=n,t.fill(),t.lineWidth=3,t.strokeStyle=`rgba(170,185,205,.8)`,t.stroke()}),n(3,()=>{let e=t.createRadialGradient(0,0,0,0,0,22);e.addColorStop(0,`rgba(255,255,255,1)`),e.addColorStop(1,`rgba(255,255,255,0)`),t.fillStyle=e,t.beginPath(),t.arc(0,0,22,0,6.29),t.fill(),t.fillStyle=`rgba(255,255,255,.95)`;for(let e of[0,Math.PI/2])t.save(),t.rotate(e),t.beginPath(),t.moveTo(0,-60),t.lineTo(4,0),t.lineTo(0,60),t.lineTo(-4,0),t.closePath(),t.fill(),t.restore()});let r=new oe(e);return r.colorSpace=d,r}var He=`
  attribute float aTam; attribute float aRot; attribute float aTipo; attribute float aFase;
  uniform float uEscala; uniform float uTiempo;
  varying float vRot; varying float vTipo; varying float vBrillo; varying float vVuelta;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = max(1.5, aTam * uEscala / -mv.z);
    float giro = (fract(aFase * 7.31) - 0.5) * 2.4;
    vRot = aRot + uTiempo * giro;
    vVuelta = 0.45 + 0.55 * abs(cos(uTiempo * (0.6 + fract(aFase * 3.7)) + aFase * 9.0)); // la escamita da vueltas
    vTipo = aTipo;
    float destello = pow(max(0.0, sin(uTiempo * (1.6 + fract(aFase * 5.3) * 2.5) + aFase * 31.0)), 28.0);
    vBrillo = aTipo > 2.5 ? 0.5 + 9.0 * destello : 1.0;
  }`,Ue=`
  uniform sampler2D uAtlas; uniform vec3 uTinte; uniform float uOpacidad;
  varying float vRot; varying float vTipo; varying float vBrillo; varying float vVuelta;
  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float c = cos(vRot), s = sin(vRot);
    p = mat2(c, -s, s, c) * p;
    if (vTipo > 1.5 && vTipo < 2.5) p.y /= max(0.2, vVuelta);   // la escamita plana se ve de canto al girar
    p += 0.5;
    if (p.x < 0.0 || p.y < 0.0 || p.x > 1.0 || p.y > 1.0) discard;
    float t = floor(vTipo + 0.5);
    vec2 uv = (p + vec2(mod(t, 2.0), 1.0 - floor(t / 2.0))) * 0.5;
    vec4 col = texture2D(uAtlas, uv);
    if (col.a < 0.03) discard;
    gl_FragColor = vec4(col.rgb * uTinte * vBrillo, col.a * uOpacidad);
  }`;function We(e,t,n,r){let i=new D(e,t,n*4,4),a=i.attributes.position,o=Math.random()*6.28;for(let i=0;i<a.count;i++){let s=a.getX(i),c=a.getY(i),l=a.getZ(i),u=(c+t/2)/t;if(u>.999)continue;let d=Math.atan2(l,s),f=1+(.17*Math.abs(Math.sin(d*n/2+o))-.08+.05*Math.sin(d*13+o))*(1-u),p=c<-t/2+.01&&Math.hypot(s,l)>e*.5;a.setXYZ(i,s*f,c-(p?(f-.9)*r:0),l*f)}return i.computeVertexNormals(),i}function Ge(n,i){let{ligero:o}=i,c=!o,h=!1,g=new de({canvas:n,antialias:!0,alpha:!1,powerPreference:`high-performance`}),_=Math.min(devicePixelRatio,o?1:1.75);g.setPixelRatio(_),g.toneMapping=4,g.toneMappingExposure=1,g.shadowMap.enabled=c,g.shadowMap.type=2;let y=new t;y.background=new x(`#120f18`);let se=new ve(g),_e=se.fromScene(new ye,.04).texture;y.environment=_e,y.environmentIntensity=.85;let D=`/feria/`,Ce=null,O=null;ze(D+`fx/esfera/entorno.webp`,o?512:1024).then(e=>{h?e.dispose():(Ce=e,O=se.fromEquirectangular(e).texture,y.environment=O,y.environmentIntensity=.9,y.environmentRotation.y=y.backgroundRotation.y=-.9,y.background=e,y.backgroundBlurriness=o?.5:.32,y.backgroundIntensity=.32)}).catch(()=>{});let k=new ge(32,1,5,6e3);k.position.set(-140,250,400);let A=new me(k,n);A.target.set(0,106,0),A.enableDamping=!0,A.dampingFactor=.07,A.enablePan=!1,A.minDistance=190,A.maxDistance=720,A.minPolarAngle=.08,A.maxPolarAngle=Math.PI*.485,A.rotateSpeed=.75,A.autoRotate=!0,A.autoRotateSpeed=-.8;let j=new m(`#ffd9b0`,2.1);if(j.position.set(-160,320,170),c){j.castShadow=!0,j.shadow.mapSize.set(2048,2048);let e=j.shadow.camera;e.left=-170,e.right=170,e.top=170,e.bottom=-170,e.near=50,e.far=900,j.shadow.bias=-4e-4,j.shadow.normalBias=.6,j.shadow.radius=5}y.add(j,j.target);let M=new m(`#9cc4ff`,.9);M.position.set(200,180,-260),y.add(M),y.add(new fe(`#ffe9d2`,`#2a1a10`,.25));let Oe=new ce(`#ffb35c`,6e3,260,2);Oe.position.set(0,110,-20),y.add(Oe);let ke=new ne,N=(e,t,n)=>ke.load(D+`fx/esfera/`+e,e=>{e.colorSpace=t?d:``,e.wrapS=e.wrapT=a,e.repeat.set(...n),e.anisotropy=g.capabilities.getMaxAnisotropy()}),Me=[[0,0],[84,0],[87,2],[87.5,6],[85,10],[80.5,13],[79.5,36],[77,39.5],[71,41.5],[62,42],[0,42]].map(([e,t])=>new T(e,t)),P=new w({map:N(`nogal-color.webp`,!0,[3,1]),normalMap:N(`nogal-normal.webp`,!1,[3,1]),roughnessMap:N(`nogal-rugosidad.webp`,!1,[3,1]),normalScale:new T(.55,.55),roughness:1,clearcoat:.85,clearcoatRoughness:.14,color:`#e9d7c6`}),I=new b(new f(Me,128),P);I.castShadow=I.receiveShadow=c,y.add(I);let Ge=new w({color:`#e2bd74`,metalness:1,roughness:.22,clearcoat:.4,clearcoatRoughness:.1}),Ke=new b(new te(80.6,1.3,20,160),Ge);Ke.rotation.x=Math.PI/2,Ke.position.y=13.4,y.add(Ke);let qe=Ke.clone();qe.scale.setScalar(79.6/80.6),qe.position.y=35.6,y.add(qe),ke.load(D+`img/logo.webp`,e=>{if(h)return;e.colorSpace=d,e.anisotropy=8;let t=79.9,n=new b(new ae(80.15,80.15,22,48,1,!0,-.22642886942010848/2,18.09166666666667/t),Ge);n.position.y=24.6,y.add(n);let r=new b(new ae(80.35000000000001,80.35000000000001,19,48,1,!0,-.17636629119733/2,14.091666666666667/t),new E({map:e,transparent:!0,roughness:.45,metalness:0,polygonOffset:!0,polygonOffsetFactor:-2}));r.material.map.wrapS=pe,r.position.y=24.6,y.add(r)});let Je=(e,t=256)=>{let n=document.createElement(`canvas`);n.width=n.height=t;let r=n.getContext(`2d`),i=r.createRadialGradient(t/2,t/2,0,t/2,t/2,t/2);return e.forEach(([e,t])=>i.addColorStop(e,t)),r.fillStyle=i,r.fillRect(0,0,t,t),new oe(n)},L=new b(new he(900,96),new E({map:N(`nogal-color.webp`,!0,[5,5]),normalMap:N(`nogal-normal.webp`,!1,[5,5]),roughnessMap:N(`nogal-rugosidad.webp`,!1,[5,5]),roughness:1,color:`#9b8574`,transparent:!0,alphaMap:Je([[0,`#fff`],[.45,`#fff`],[1,`#000`]]),depthWrite:!1}));L.rotation.x=-Math.PI/2,L.position.y=-.3,L.receiveShadow=c,L.renderOrder=-2,y.add(L);let Ye=(e,t,n,r=0,i=0)=>{let a=new b(new ue(e,e),t);return a.rotation.x=-Math.PI/2,a.position.set(r,n,i),a.renderOrder=-1,a};y.add(Ye(240,new be({map:Je([[0,`rgba(0,0,0,.75)`],[.62,`rgba(0,0,0,.35)`],[1,`rgba(0,0,0,0)`]]),transparent:!0,depthWrite:!1}),.05));let Xe=Ye(150,new be({map:Je([[0,`rgba(255,200,130,.9)`],[.4,`rgba(255,190,120,.45)`],[1,`rgba(255,180,110,0)`]]),transparent:!0,depthWrite:!1,blending:2,opacity:.2}),.1,88,-112);Xe.scale.set(1,.62,1),Xe.rotation.z=.6,y.add(Xe);let R=Math.sqrt(6525)-.6,Ze=new f([...Array(33)].map((e,t)=>{let n=t/32;return new T(R*(1-n),Ie+10*Math.sin(n*Math.PI/2)**1.4)}),144);{let e=Ze.attributes.position;for(let t=0;t<e.count;t++){let n=e.getX(t),r=e.getZ(t),i=Math.hypot(n,r),a=Re(R,R*.8,i),o=Math.sin(n*.11+1.3)*Math.cos(r*.09)*1.6+Math.sin(n*.27-r*.21)*.6+Math.sin(r*.5+n*.05)*.25;e.setY(t,e.getY(t)+o*a)}Ze.computeVertexNormals()}let Qe=new b(Ze,new w({color:`#f6f9ff`,roughness:.78,normalMap:Be(),normalScale:new T(.35,.35),sheen:1,sheenColor:new x(`#e4f1ff`),sheenRoughness:.35,emissive:`#1b2230`,emissiveIntensity:.25}));Qe.receiveShadow=c,y.add(Qe);let z=e=>{let t=1-Math.min(1,e/R);return Ie+10*Math.sin(t*Math.PI/2)**1.4},$e=new E({color:`#4e331f`,roughness:.95}),et=new w({color:`#ffffff`,roughness:.8,sheen:1,sheenColor:new x(`#e4f1ff`)}),tt=[],B=(e,t,n,i,a=!1)=>{let o=new E({color:i,roughness:.82}),l=new r,u=z(Math.hypot(e,t))-1,d=new b(new ae(n*.045,n*.06,n*.2,12),$e);d.position.y=n*.1,l.add(d);for(let r=0;r<4;r++){let i=r/3,a=n*(.36-i*.22),c=n*(.36-i*.1),d=n*(.15+i*.5),f=new b(We(a,c,9,c*.22),o);f.position.y=d+c/2,f.rotation.y=r*.7,l.add(f);let p=new b(We(a*.66,c*.42,9,c*.12),et);p.position.y=d+c*.8,p.rotation.y=r*.7+.2,l.add(p);for(let n=0;n<7;n++){let i=n/7*Math.PI*2+r*.9;tt.push(new s(e+Math.cos(i)*a*.84,u+d+c*.16,t+Math.sin(i)*a*.84))}}if(a){let e=new b(new Se(n*.055,0),new E({color:`#ffd76a`,emissive:`#ffc84a`,emissiveIntensity:2.2,metalness:.6,roughness:.3}));e.position.y=n*.98,e.scale.set(1,1.35,.45),l.add(e)}l.traverse(e=>{e.isMesh&&(e.castShadow=c,e.receiveShadow=c)}),l.position.set(e,u,t),y.add(l)};B(-40,-38,62,`#1b5537`),B(4,-52,78,`#174d31`,!0),B(46,-36,56,`#1f5c3c`),B(-62,-6,40,`#21603f`),B(64,4,36,`#1a5234`);let nt=new l(new p(1.05,10,8),new be({toneMapped:!1}),tt.length),rt=[`#ffcf5a`,`#ff4d5e`,`#5ad1ff`,`#9dff8a`,`#ffffff`].map(e=>new x(e).multiplyScalar(c?3.2:2.2)),it=new e;tt.forEach((e,t)=>{it.makeTranslation(e.x,e.y,e.z),nt.setMatrixAt(t,it),nt.setColorAt(t,rt[t%rt.length])}),y.add(nt);let V=new r;y.add(V);let H=[];function at(e){let t=e.toUpperCase().replace(/[^A-ZÑ]/g,``).slice(0,7)||`NOEL`;V.clear(),H=[];let n=t.length;t.split(``).forEach((e,t)=>{let r=n===1||t===0?`Inicio sin llavero`:t===n-1?`Final`:`Medio`,i=Ee(r,Le[t%Le.length]),a=we({tipo:`letra`,valor:e,juego:t%2?`ninos`:`ninas`}),o=(t-(n-1)/2)*25;i.position.x=o,a.position.x=o,a.userData.i=t,V.add(i,a),H.push({obj:a,pulsa:0})}),V.traverse(e=>{e.isMesh&&(e.castShadow=c,e.receiveShadow=c)});let r=Math.min(1.3,135/(n*25));V.scale.setScalar(r),V.position.set(0,z(0)-3.5,24),V.rotation.set(-.06,-.08,0)}at(i.nombre);let U=new b(new p(Fe,128,96),o?new w({color:`#ffffff`,transparent:!0,opacity:.1,roughness:.03,metalness:0,clearcoat:1,depthWrite:!1,envMapIntensity:1.6,specularIntensity:1}):new w({color:`#ffffff`,transmission:1,thickness:5,ior:1.5,roughness:.015,dispersion:.35,clearcoat:1,clearcoatRoughness:.015,specularIntensity:1,envMapIntensity:1.5,attenuationColor:new x(`#eef8ff`),attenuationDistance:700}));U.position.y=F,U.renderOrder=2,U.material.depthWrite=!1,y.add(U);let W=o?380:1300,G=new Float32Array(W*3),K=new Float32Array(W*3),ot=new Float32Array(W),st=new Float32Array(W),q=new Float32Array(W),ct=new Float32Array(W),J=new Uint8Array(W),lt=e=>{for(;;){let t=(Math.random()*2-1)*89,n=F+(Math.random()*2-1)*89,r=(Math.random()*2-1)*89;if(t*t+(n-F)**2+r*r<7921&&n>z(Math.hypot(t,r))+2){G.set([t,n,r],e*3);return}}};for(let e=0;e<W;e++){lt(e);let t=Math.random(),n=t<.6?2:t<.82?0:t<.86?1:3;if(q[e]=n,st[e]=Math.random()*6.28,ct[e]=Math.random(),ot[e]=n===3?2.4+Math.random()*2.2:n===1?3+Math.random()*1.6:n===0?3+Math.random()*2.4:2.3+Math.random()*2.2,Math.random()<.55){let t=G[e*3],n=G[e*3+2];G[e*3+1]=z(Math.hypot(t,n))+.6,J[e]=1}}let Y=new xe;Y.setAttribute(`position`,new C(G,3)),Y.setAttribute(`aTam`,new C(ot,1)),Y.setAttribute(`aRot`,new C(st,1)),Y.setAttribute(`aTipo`,new C(q,1)),Y.setAttribute(`aFase`,new C(ct,1));let ut={uAtlas:{value:Ve()},uEscala:{value:400},uTiempo:{value:0},uTinte:{value:new x(`#fff8f0`)},uOpacidad:{value:.96}},dt=new ie(Y,new S({uniforms:ut,vertexShader:He,fragmentShader:Ue,transparent:!0,depthWrite:!1}));dt.renderOrder=1,dt.frustumCulled=!1,y.add(dt);let ft=null;if(c){let e=new Float32Array(1260),t=new Float32Array(420),n=new Float32Array(420).fill(3),r=new Float32Array(420),i=new Float32Array(420);for(let n=0;n<420;n++){let a=Math.random()*6.28,o=Math.sqrt(Math.random())*R*.97;e.set([Math.cos(a)*o,z(o)+.9,Math.sin(a)*o],n*3),t[n]=1.6+Math.random()*1.8,r[n]=Math.random()*6.28,i[n]=Math.random()}let a=new xe;a.setAttribute(`position`,new C(e,3)),a.setAttribute(`aTam`,new C(t,1)),a.setAttribute(`aRot`,new C(r,1)),a.setAttribute(`aTipo`,new C(n,1)),a.setAttribute(`aFase`,new C(i,1)),ft=new ie(a,new S({uniforms:{...ut,uTinte:{value:new x(`#ffffff`)},uOpacidad:{value:.9}},vertexShader:He,fragmentShader:Ue,transparent:!0,depthWrite:!1,blending:2})),ft.renderOrder=1,y.add(ft)}let X=0;function Z(e=1){X=Math.min(2.2,X+e);for(let t=0;t<W;t++)J[t]&&Math.random()<.55*e&&(J[t]=0,K[t*3+1]=20+Math.random()*50*e),K[t*3]+=(Math.random()-.5)*70*e,K[t*3+2]+=(Math.random()-.5)*70*e}let Q=null,pt=null;c&&(Q=new Ae(g,new v(1,1,{type:u,samples:4})),Q.addPass(new je(y,k)),pt=new Ne(new T(1,1),.36,.5,.9),Q.addPass(pt),Q.addPass(new Pe));let mt=new ee,ht=new T,$=null,gt=performance.now(),_t=e=>{$={x:e.clientX,y:e.clientY,t:performance.now()},A.autoRotate=!1},vt=e=>{if(gt=performance.now(),!$||Math.hypot(e.clientX-$.x,e.clientY-$.y)>8||performance.now()-$.t>450){$=null;return}$=null;let t=n.getBoundingClientRect();ht.set((e.clientX-t.left)/t.width*2-1,-((e.clientY-t.top)/t.height)*2+1),mt.setFromCamera(ht,k);let r=mt.intersectObjects(H.map(e=>e.obj),!0)[0];if(r){let e=r.object;for(;e&&e.userData.i===void 0;)e=e.parent;let t=e?H[e.userData.i]:void 0;if(t){t.pulsa=1,De(),Z(.15);return}}mt.intersectObject(U)[0]&&Z(.35)};n.addEventListener(`pointerdown`,_t),n.addEventListener(`pointerup`,vt);let yt=new s().subVectors(k.position,A.target).normalize();A.addEventListener(`start`,()=>{A.autoRotate=!1}),A.addEventListener(`end`,()=>{gt=performance.now()});let bt=e=>{let t=e.acceleration;if(!t)return;let n=Math.hypot(t.x??0,t.y??0,t.z??0);n>12&&Z(Math.min(.6,n/50))};addEventListener(`devicemotion`,bt);let xt=()=>{let e=n.getBoundingClientRect();g.setSize(e.width,e.height,!1),Q?.setPixelRatio(_),Q?.setSize(e.width,e.height),pt?.setSize(e.width*_,e.height*_),k.aspect=e.width/Math.max(1,e.height);let t=k.aspect<.8;k.fov=t?40:32,k.updateProjectionMatrix(),ut.uEscala.value=e.height*_/2/Math.tan(re.degToRad(k.fov/2));let r=re.degToRad(k.fov/2),i=Math.atan(Math.tan(r)*k.aspect),a=Math.max(130/Math.tan(r),108/Math.tan(i))*(t?1:1.12);A.target.set(0,F-(t?46:40),0),A.minDistance=a*.55,A.maxDistance=a*1.6;let o=k.position.clone().sub(A.target).normalize();k.position.copy(A.target).addScaledVector(o,a),A.update()},St=new ResizeObserver(xt);St.observe(n),xt();let Ct=new le,wt=new s,Tt=0,Et=()=>{Tt=requestAnimationFrame(Et);let e=Math.min(.05,Ct.getDelta()),t=Ct.elapsedTime;ut.uTiempo.value=t;let n=wt.subVectors(k.position,A.target).normalize(),r=n.angleTo(yt)/Math.max(e,.001);yt.copy(n),!A.autoRotate&&r>2.2&&Z(Math.min(.25,(r-2.2)*.04)),X*=Math.exp(-e*.7);for(let n=0;n<W;n++){if(J[n])continue;let r=n*3,i=G[r],a=G[r+1],o=G[r+2],s=X*26,c=q[n]===3?-6:q[n]===2?-7.5:-10;K[r]+=(-o*.012*s+Math.sin(t*1.7+n)*X*18)*e,K[r+2]+=(i*.012*s+Math.cos(t*1.3+n*.7)*X*18)*e,K[r+1]+=(c+Math.sin(t*2.1+n*1.3)*X*22)*e;let l=Math.exp(-e*1.6);K[r]*=l,K[r+1]*=l,K[r+2]*=l;let u=q[n]===2?2.2:1.2;i+=(K[r]+Math.sin(t*.8+n)*u)*e,a+=K[r+1]*e,o+=(K[r+2]+Math.cos(t*.7+n*1.7)*u*.6)*e;let d=a-F,f=Math.sqrt(i*i+d*d+o*o);if(f>91){let e=91/f;i*=e,o*=e,a=F+d*e,K[r]*=-.3,K[r+1]*=-.3,K[r+2]*=-.3}let p=z(Math.hypot(i,o))+.6;a<p&&(a=p,X<.25?(J[n]=1,K[r]=K[r+1]=K[r+2]=0):K[r+1]=Math.abs(K[r+1])*.4),G[r]=i,G[r+1]=a,G[r+2]=o}Y.attributes.position.needsUpdate=!0,H.forEach(t=>{t.pulsa>0&&(t.pulsa=Math.max(0,t.pulsa-e*6),t.obj.position.y=-Te*Math.sin(t.pulsa*Math.PI))}),Oe.intensity=5200+Math.sin(t*3.1)*500+Math.sin(t*7.3)*300,!A.autoRotate&&!$&&performance.now()-gt>6e3&&(A.autoRotate=!0),A.update(e),Q?Q.render(e):g.render(y,k)};return Et(),setTimeout(()=>Z(1.2),350),{nombre:at,agitar:Z,cerrar(){h=!0,cancelAnimationFrame(Tt),St.disconnect(),A.dispose(),n.removeEventListener(`pointerdown`,_t),n.removeEventListener(`pointerup`,vt),removeEventListener(`devicemotion`,bt),Q?.dispose(),Ce?.dispose(),O?.dispose(),_e.dispose(),se.dispose(),g.dispose(),g.forceContextLoss(),ft?.geometry.dispose(),Y.dispose()}}}export{Ge as abrirEsfera};