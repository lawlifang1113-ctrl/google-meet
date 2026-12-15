class MeetVirtualBackground {
  constructor(imageUrl) {
    this.imageUrl = imageUrl;
    this.enabled = true;
    this.cameraStream = null;
    this.video = document.createElement('video');
    this.video.autoplay = true;
    this.video.muted = true;
    this.video.playsInline = true;
    this.canvas = document.createElement('canvas');
    this.canvas.width = 640;
    this.canvas.height = 480;
    this.ctx = this.canvas.getContext('2d');
    this.background = new Image();
    this.background.src = imageUrl;
    this.ready = false;
    this.busy = false;
    this.running = false;
    this.segmentation = null;
    this.outputStream = null;
  }

  async start(cameraStream) {
    this.cameraStream = cameraStream;
    this.video.srcObject = cameraStream;
    await this.video.play();
    await new Promise((resolve, reject) => {
      if (this.background.complete && this.background.naturalWidth) return resolve();
      this.background.onload = resolve;
      this.background.onerror = () => reject(new Error('Unable to load virtual background image'));
    });

    if (typeof SelfieSegmentation === 'undefined') {
      throw new Error('Virtual background library could not load. Check your internet connection.');
    }

    this.segmentation = new SelfieSegmentation({
      locateFile: file => `https://cdn.jsdelivr.net/npm/@mediapipe/selfie_segmentation/${file}`
    });
    this.segmentation.setOptions({ modelSelection: 1 });
    this.segmentation.onResults(results => this.draw(results));
    await this.segmentation.initialize();
    this.running = true;
    this.outputStream = this.canvas.captureStream(24);
    cameraStream.getAudioTracks().forEach(track => this.outputStream.addTrack(track));
    this.loop();
    return this.outputStream;
  }

  async loop() {
    if (!this.running) return;
    if (!this.busy && this.video.readyState >= 2) {
      this.busy = true;
      try {
        await this.segmentation.send({ image: this.video });
      } catch (error) {
        console.warn('Virtual background frame failed:', error);
      } finally {
        this.busy = false;
      }
    }
    requestAnimationFrame(() => this.loop());
  }

  draw(results) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    ctx.save();
    ctx.clearRect(0, 0, w, h);
    if (this.enabled) {
      ctx.drawImage(results.segmentationMask, 0, 0, w, h);
      ctx.globalCompositeOperation = 'source-in';
      ctx.drawImage(results.image, 0, 0, w, h);
      ctx.globalCompositeOperation = 'destination-over';
      this.drawCover(this.background, ctx, w, h);
    } else {
      ctx.drawImage(results.image, 0, 0, w, h);
    }
    ctx.restore();
  }

  drawCover(image, ctx, width, height) {
    const scale = Math.max(width / image.width, height / image.height);
    const sw = width / scale;
    const sh = height / scale;
    const sx = (image.width - sw) / 2;
    const sy = (image.height - sh) / 2;
    ctx.drawImage(image, sx, sy, sw, sh, 0, 0, width, height);
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
  }

  getVideoTrack() {
    return this.outputStream?.getVideoTracks()[0] || null;
  }

  stop() {
    this.running = false;
    this.segmentation?.close();
    this.outputStream?.getVideoTracks().forEach(track => track.stop());
    this.outputStream = null;
  }
}
window.MeetVirtualBackground = MeetVirtualBackground;
