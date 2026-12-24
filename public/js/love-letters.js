import * as THREE from 'three';

const canvas = document.getElementById('love-letters-canvas');
if (!canvas) {
    throw new Error('Canvas introuvable');
}

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance'
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setClearColor(0x000000, 0);
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.1, 80);
camera.position.set(0, 0, 12);

scene.add(new THREE.AmbientLight(0xffffff, 1.15));

const keyLight = new THREE.DirectionalLight(0xfff6ea, 1.4);
keyLight.position.set(5, 7, 10);
scene.add(keyLight);

const fillLight = new THREE.DirectionalLight(0x9ad8ff, 0.7);
fillLight.position.set(-7, -2, 8);
scene.add(fillLight);

function makePaperTexture({
    paper = '#fff6ea',
    ink = '#5b4636',
    seal = '#d4534a',
    lines = true,
    title = ''
} = {}) {
    const size = 512;
    const canvasTex = document.createElement('canvas');
    canvasTex.width = size;
    canvasTex.height = size;
    const ctx = canvasTex.getContext('2d');

    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = 'rgba(91, 70, 54, 0.22)';
    ctx.lineWidth = 12;
    ctx.strokeRect(16, 16, size - 32, size - 32);

    if (title) {
        ctx.fillStyle = ink;
        ctx.font = '600 46px Georgia, serif';
        ctx.fillText(title, 52, 96);
    }

    if (lines) {
        ctx.strokeStyle = 'rgba(79, 172, 254, 0.38)';
        ctx.lineWidth = 4;
        for (let y = 150; y < 420; y += 38) {
            ctx.beginPath();
            ctx.moveTo(52, y);
            ctx.lineTo(460, y);
            ctx.stroke();
        }
        ctx.fillStyle = 'rgba(91, 70, 54, 0.7)';
        ctx.font = 'italic 30px Georgia, serif';
        ctx.fillText('avec tout mon cœur', 52, 468);
    }

    ctx.beginPath();
    ctx.fillStyle = seal;
    ctx.arc(size - 88, size - 88, 40, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff6ea';
    ctx.font = '700 36px Georgia, serif';
    ctx.fillText('♥', size - 103, size - 76);

    const texture = new THREE.CanvasTexture(canvasTex);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    return texture;
}

function makeEnvelopeTexture() {
    const w = 640;
    const h = 420;
    const canvasTex = document.createElement('canvas');
    canvasTex.width = w;
    canvasTex.height = h;
    const ctx = canvasTex.getContext('2d');

    ctx.fillStyle = '#f8ead8';
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#efd8bc';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w / 2, h * 0.54);
    ctx.lineTo(w, 0);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(91, 70, 54, 0.25)';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, w - 16, h - 16);

    ctx.beginPath();
    ctx.fillStyle = '#d4534a';
    ctx.arc(w / 2, h * 0.52, 36, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff6ea';
    ctx.font = '700 34px Georgia, serif';
    ctx.fillText('♥', w / 2 - 13, h * 0.52 + 12);

    const texture = new THREE.CanvasTexture(canvasTex);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
}

function createLetterMesh(kind) {
    const group = new THREE.Group();
    const isEnvelope = kind === 'envelope';
    const width = isEnvelope ? 2.15 : 1.7;
    const height = isEnvelope ? 1.42 : 2.15;

    const geometry = new THREE.PlaneGeometry(width, height, 10, 10);
    const positions = geometry.attributes.position;
    for (let i = 0; i < positions.count; i++) {
        const x = positions.getX(i);
        const y = positions.getY(i);
        positions.setZ(i, Math.sin(x * 2.2) * 0.035 + Math.cos(y * 1.8) * 0.03);
    }
    geometry.computeVertexNormals();

    const texture = isEnvelope
        ? makeEnvelopeTexture()
        : makePaperTexture({
            title: kind === 'note' ? 'Pour toi' : '',
            lines: kind !== 'blank'
        });

    const material = new THREE.MeshStandardMaterial({
        map: texture,
        roughness: 0.58,
        metalness: 0.02,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.98
    });

    const shadow = new THREE.Mesh(
        new THREE.PlaneGeometry(width * 1.08, height * 1.08),
        new THREE.MeshBasicMaterial({
            color: 0x102030,
            transparent: true,
            opacity: 0.28,
            side: THREE.DoubleSide
        })
    );
    shadow.position.z = -0.04;
    group.add(shadow);
    group.add(new THREE.Mesh(geometry, material));

    const rim = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.PlaneGeometry(width, height)),
        new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 })
    );
    group.add(rim);
    return group;
}

const kinds = ['envelope', 'letter', 'note', 'envelope', 'letter'];
const letters = [];
const count = window.innerWidth < 768 ? 11 : 18;

for (let i = 0; i < count; i++) {
    const letter = createLetterMesh(kinds[i % kinds.length]);
    const side = i % 2 === 0 ? -1 : 1;
    const cornerBoost = i < 4 ? 1.12 : 1;
    letter.position.set(
        THREE.MathUtils.randFloat(0.6, 7.4) * (i % 5 === 0 ? -0.35 : 1),
        THREE.MathUtils.randFloatSpread(10),
        THREE.MathUtils.randFloat(-1.2, 4.4)
    );
    letter.rotation.set(
        THREE.MathUtils.randFloat(-0.35, 0.35),
        THREE.MathUtils.randFloat(-0.55, 0.55),
        THREE.MathUtils.randFloat(-0.35, 0.35)
    );
    letter.scale.setScalar(THREE.MathUtils.randFloat(1.05, 1.5) * cornerBoost);
    scene.add(letter);

    letters.push({
        mesh: letter,
        drift: THREE.MathUtils.randFloat(0.18, 0.42),
        spin: THREE.MathUtils.randFloat(-0.22, 0.22),
        bob: THREE.MathUtils.randFloat(0.45, 1.05),
        phase: Math.random() * Math.PI * 2,
        originX: letter.position.x,
        originY: letter.position.y
    });
}

const pointer = { x: 0, y: 0 };
window.addEventListener('pointermove', (event) => {
    pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
    pointer.y = -(event.clientY / window.innerHeight) * 2 + 1;
});

function onResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', onResize);

const clock = new THREE.Clock();

function animate() {
    const t = clock.getElapsedTime();
    const motion = prefersReducedMotion ? 0.2 : 1;

    camera.position.x += (pointer.x * 0.55 - camera.position.x) * 0.035;
    camera.position.y += (pointer.y * 0.3 - camera.position.y) * 0.035;
    camera.lookAt(0, 0, 0);

    letters.forEach((letter) => {
        const mesh = letter.mesh;
        mesh.position.y = letter.originY + Math.sin(t * letter.bob + letter.phase) * 0.55 * motion;
        mesh.position.x = letter.originX + Math.sin(t * letter.drift + letter.phase) * 0.35 * motion;
        mesh.rotation.z = Math.sin(t * 0.4 + letter.phase) * 0.18;
        mesh.rotation.y += letter.spin * 0.006 * motion;
        mesh.rotation.x = Math.sin(t * 0.3 + letter.phase) * 0.16;
    });

    renderer.render(scene, camera);
    requestAnimationFrame(animate);
}

animate();
