/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { LofiStyle } from "../types";

export class AmbientSynth {
  private audioCtx: AudioContext | null = null;
  private rootGain: GainNode | null = null;
  private droneOsc1: OscillatorNode | null = null;
  private droneOsc2: OscillatorNode | null = null;
  private droneOsc3: OscillatorNode | null = null; // Extra drone for richer chord voicings
  private lfo: OscillatorNode | null = null;
  private lfo2: OscillatorNode | null = null; // Extra LFO for style-specific modulations
  private noiseNode: AudioBufferSourceNode | null = null;
  private style: LofiStyle = "study";

  constructor() {}

  /**
   * Initializes and starts the synthesized ambient lo-fi track of the requested style.
   */
  public start(parentCtx: AudioContext, style: LofiStyle = "study") {
    this.stop(); // Ensure any existing instance is cleaned up first
    this.audioCtx = parentCtx;
    this.style = style;

    try {
      const ctx = this.audioCtx;

      // 1. Root Master Gain Node (Starts low)
      this.rootGain = ctx.createGain();
      this.rootGain.gain.setValueAtTime(0.08, ctx.currentTime);
      this.rootGain.connect(ctx.destination);

      // 2. Setup Style-Specific Synthesizer Parameters
      let freq1 = 110.00; // A2
      let freq2 = 164.81; // E3 (Fifth)
      let freq3 = 220.00; // A3 (Octave)
      let type1: OscillatorType = "sine";
      let type2: OscillatorType = "sine";
      let type3: OscillatorType = "sine";
      let droneVolume = 0.22;
      let lfoFreq = 0.08; // slow sweep
      let lfoDepth = 80;
      let filterCutoff = 220;
      let filterQ = 1.5;
      let filterType: BiquadFilterType = "lowpass";
      
      let noiseType: "brown" | "pink" | "vinyl" = "vinyl";
      let noiseVolume = 0.035;
      let noiseFilterFreq = 1000;
      let noiseFilterQ = 1.0;
      let noiseFilterType: BiquadFilterType = "bandpass";

      if (style === "rainy") {
        // Melancholic chord (G#2 at 103.83Hz, D#3 at 155.56Hz, C3 at 130.81Hz for major/minor moodiness)
        freq1 = 103.83;
        freq2 = 155.56;
        freq3 = 130.81;
        type1 = "triangle";
        type2 = "sine";
        type3 = "sine";
        droneVolume = 0.28;
        lfoFreq = 0.05; // extremely slow wind sweep
        lfoDepth = 110;
        filterCutoff = 180;
        filterQ = 2.5; // resonance for bubbly rain drops
        noiseType = "brown"; // Brown noise mimics deep waterfall/steady rain
        noiseVolume = 0.07;
        noiseFilterFreq = 350; // deeply filtered rain sound
        noiseFilterType = "lowpass";
      } else if (style === "cyber") {
        // Futuristic Cyber chord (A#2 at 116.54Hz, F3 at 174.61Hz, D3 at 146.83Hz)
        freq1 = 116.54;
        freq2 = 174.61;
        freq3 = 146.83;
        type1 = "sawtooth"; // Rich neon saw
        type2 = "triangle";
        type3 = "sine";
        droneVolume = 0.15; // Sawtooth is louder, lower master volume
        lfoFreq = 0.14; // Faster pulse
        lfoDepth = 150;
        filterCutoff = 320;
        filterQ = 4.0; // High resonance for acid synth-pad feel
        noiseType = "pink"; // Pink noise with a neon electronic hum
        noiseVolume = 0.05;
        noiseFilterFreq = 850;
        noiseFilterQ = 3.0; // ringing buzz feel
        noiseFilterType = "bandpass";
      } else {
        // Quiet Study: Classic warm cozy vinyl
        freq1 = 110.00;
        freq2 = 164.81;
        freq3 = 220.00;
        type1 = "triangle";
        type2 = "sine";
        type3 = "sine";
        droneVolume = 0.20;
        lfoFreq = 0.07;
        lfoDepth = 60;
        filterCutoff = 250;
        filterQ = 1.0;
        noiseType = "vinyl";
        noiseVolume = 0.04;
        noiseFilterFreq = 1200;
        noiseFilterType = "bandpass";
      }

      // 3. Drone Oscillators Setup
      this.droneOsc1 = ctx.createOscillator();
      this.droneOsc1.type = type1;
      this.droneOsc1.frequency.setValueAtTime(freq1, ctx.currentTime);

      this.droneOsc2 = ctx.createOscillator();
      this.droneOsc2.type = type2;
      this.droneOsc2.frequency.setValueAtTime(freq2, ctx.currentTime);

      this.droneOsc3 = ctx.createOscillator();
      this.droneOsc3.type = type3;
      this.droneOsc3.frequency.setValueAtTime(freq3, ctx.currentTime);

      // 4. Sweepable main lowpass filter
      const mainFilter = ctx.createBiquadFilter();
      mainFilter.type = filterType;
      mainFilter.Q.setValueAtTime(filterQ, ctx.currentTime);
      mainFilter.frequency.setValueAtTime(filterCutoff, ctx.currentTime);

      // 5. LFO to sweep the lowpass filter cutoff dynamically
      this.lfo = ctx.createOscillator();
      this.lfo.type = "sine";
      this.lfo.frequency.setValueAtTime(lfoFreq, ctx.currentTime);

      const lfoGain = ctx.createGain();
      lfoGain.gain.setValueAtTime(lfoDepth, ctx.currentTime);

      this.lfo.connect(lfoGain);
      lfoGain.connect(mainFilter.frequency);

      // Secondary LFO for Cyber City "neon pulse" or Rainy "wind gusts"
      if (style === "cyber") {
        this.lfo2 = ctx.createOscillator();
        this.lfo2.type = "sawtooth";
        this.lfo2.frequency.setValueAtTime(4.0, ctx.currentTime); // 4Hz neon stutter modulation

        const pulseGain = ctx.createGain();
        pulseGain.gain.setValueAtTime(25, ctx.currentTime);

        this.lfo2.connect(pulseGain);
        pulseGain.connect(mainFilter.frequency);
      } else if (style === "rainy") {
        this.lfo2 = ctx.createOscillator();
        this.lfo2.type = "sine";
        this.lfo2.frequency.setValueAtTime(0.02, ctx.currentTime); // extremely slow: 50 seconds storm rise

        const stormGain = ctx.createGain();
        stormGain.gain.setValueAtTime(0.08, ctx.currentTime);

        const droneMasterGain = ctx.createGain();
        droneMasterGain.gain.setValueAtTime(droneVolume, ctx.currentTime);
        this.lfo2.connect(stormGain);
        stormGain.connect(droneMasterGain.gain); // Modulates the overall drone volume to feel like wind gusts
      }

      // Connect drone oscillators to the primary filter
      const droneGain = ctx.createGain();
      droneGain.gain.setValueAtTime(droneVolume, ctx.currentTime);
      this.droneOsc1.connect(droneGain);
      this.droneOsc2.connect(droneGain);
      this.droneOsc3.connect(droneGain);
      droneGain.connect(mainFilter);

      // Connect filtered drone to master gain
      mainFilter.connect(this.rootGain);

      // 6. Synthesize Custom Audio Noise Buffer (Brownian rain, Pink cozy static, or Vinyl crackle)
      const bufferSize = ctx.sampleRate * 2.5; // 2.5 seconds loop
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);

      let lastOut = 0.0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;

        if (noiseType === "brown") {
          // Brown noise is deeply filtered accumulative walk (heavy rain feel)
          output[i] = (lastOut + 0.02 * white) / 1.018;
          lastOut = output[i];
        } else if (noiseType === "pink") {
          // Pink noise has standard 1/f spectral density (warm cyber static)
          output[i] = (lastOut + 0.12 * white) / 1.06;
          lastOut = output[i];
          // Add a very subtle cyber beep at random times
          if (Math.random() < 0.00002) {
            output[i] += Math.sin(i * 0.12) * 0.15;
          }
        } else {
          // Classic vinyl noise: White noise filtered down with vinyl pops
          output[i] = (lastOut + 0.015 * white) / 1.02;
          lastOut = output[i];
          // Random sparks for beautiful lo-fi cracks
          if (Math.random() < 0.00022) {
            output[i] += (Math.random() > 0.55 ? 0.35 : -0.35);
          }
        }
      }

      this.noiseNode = ctx.createBufferSource();
      this.noiseNode.buffer = noiseBuffer;
      this.noiseNode.loop = true;

      // Noise filter
      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = noiseFilterType;
      noiseFilter.frequency.setValueAtTime(noiseFilterFreq, ctx.currentTime);
      noiseFilter.Q.setValueAtTime(noiseFilterQ, ctx.currentTime);

      const noiseGainNode = ctx.createGain();
      noiseGainNode.gain.setValueAtTime(noiseVolume, ctx.currentTime);

      this.noiseNode.connect(noiseFilter);
      noiseFilter.connect(noiseGainNode);
      noiseGainNode.connect(this.rootGain);

      // 7. Start all generators
      this.droneOsc1.start();
      this.droneOsc2.start();
      this.droneOsc3.start();
      this.lfo.start();
      if (this.lfo2) this.lfo2.start();
      this.noiseNode.start();

    } catch (e) {
      console.error("Failed to start Ambient Synthesizer:", e);
    }
  }

  /**
   * Retrieves current active lo-fi style
   */
  public getStyle(): LofiStyle {
    return this.style;
  }

  /**
   * Smoothly transitions the background volume.
   */
  public fadeTo(targetVolume: number, durationSeconds: number = 0.4) {
    if (!this.audioCtx || !this.rootGain) return;
    try {
      const currentTime = this.audioCtx.currentTime;
      this.rootGain.gain.cancelScheduledValues(currentTime);
      this.rootGain.gain.linearRampToValueAtTime(targetVolume, currentTime + durationSeconds);
    } catch (e) {
      console.warn("Could not sweep ambient volume:", e);
    }
  }

  /**
   * Completely stops all running synth elements.
   */
  public stop() {
    try {
      if (this.droneOsc1) {
        this.droneOsc1.stop();
        this.droneOsc1.disconnect();
        this.droneOsc1 = null;
      }
      if (this.droneOsc2) {
        this.droneOsc2.stop();
        this.droneOsc2.disconnect();
        this.droneOsc2 = null;
      }
      if (this.droneOsc3) {
        this.droneOsc3.stop();
        this.droneOsc3.disconnect();
        this.droneOsc3 = null;
      }
      if (this.lfo) {
        this.lfo.stop();
        this.lfo.disconnect();
        this.lfo = null;
      }
      if (this.lfo2) {
        this.lfo2.stop();
        this.lfo2.disconnect();
        this.lfo2 = null;
      }
      if (this.noiseNode) {
        this.noiseNode.stop();
        this.noiseNode.disconnect();
        this.noiseNode = null;
      }
      if (this.rootGain) {
        this.rootGain.disconnect();
        this.rootGain = null;
      }
      this.audioCtx = null;
    } catch (e) {
      console.warn("Error cleaning up Ambient Synthesizer:", e);
    }
  }
}

