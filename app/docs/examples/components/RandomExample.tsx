import Link from 'next/link';
import { ExampleCard, UseCasesSection, KeyFeaturesSection, TechnicalDetailsSection, CodeExampleSection, HowItWorksSection, LearnMoreSection } from './';

export function RandomExample() {
  const badges = (
    <>
 <span className="ml-3 text-sm bg-card-muted text-foreground px-3 py-1 rounded">WASI P2</span>
 <span className="ml-2 text-sm bg-card-muted text-foreground px-3 py-1 rounded">Beginner</span>
    </>
  );

  return (
    <ExampleCard
      id="random-ark"
      title="random-example"
      badges={badges}
      githubUrl="https://github.com/out-layer/random-example"
      playgroundId="random-number-generator"
    >
 <p className="text-foreground mb-4">
        Generate cryptographically secure random numbers inside TEE (Trusted Execution Environment) through WASI&apos;s random interface (<code>wasi:random</code>).
      </p>

      <UseCasesSection items={[
        'Fair lottery systems requiring verifiable randomness',
        'Gaming applications needing unpredictable outcomes',
        'Cryptographic key generation',
        'Random sampling for statistical analysis'
      ]} />

      <KeyFeaturesSection items={[
 <>Uses <code>getrandom</code> crate for secure randomness</>,
        'TEE environment ensures entropy source cannot be manipulated',
        'Simple JSON input/output interface',
        'Perfect starter example for WASI development'
      ]} />

      <CodeExampleSection
        title="Input Format:"
        code={`{
  "count": 5,
  "min": 1,
  "max": 100
}`}
        description="Request 5 random numbers between 1 and 100"
      />

      <CodeExampleSection
        title="Output Format:"
        code={`{
  "numbers": [42, 17, 93, 8, 55]
}`}
      />

      <HowItWorksSection items={[
 <>WASM requests random bytes through WASI (<code>wasi:random</code>)</>,
        'Worker runtime requests entropy from TEE hardware',
        "Random bytes are generated using CPU's secure random number generator",
        'Numbers are scaled to requested range (min-max)',
        'Result returned as JSON'
      ]} />

      <TechnicalDetailsSection items={[
 <><strong>WASI Version:</strong> Preview 2 (<code>wasm32-wasip2</code>)</>,
 <><strong>Language:</strong> Rust with <code>getrandom</code> crate</>,
 <><strong>Entry Point:</strong> <code>main()</code> reads stdin, writes stdout</>,
 <><strong>Dependencies:</strong> <code>serde_json</code> for JSON parsing</>,
 <><strong>Build:</strong> <code>cargo build --release --target wasm32-wasip2</code></>
      ]} />

      <LearnMoreSection>
 <ul className="text-sm text-foreground space-y-1">
          <li>
 <Link href="/docs/wasi#wasi-preview" className="text-accent-text hover:underline">
              WASI Preview 2 Documentation
            </Link>
          </li>
          <li>
 <Link href="/playground#random-number-generator" className="text-accent-text hover:underline">
              Try in Playground
            </Link>
          </li>
          <li>
 <a href="https://github.com/out-layer/random-example" target="_blank" rel="noopener noreferrer" className="text-accent-text hover:underline">
              View Source Code
            </a>
          </li>
        </ul>
      </LearnMoreSection>
    </ExampleCard>
  );
}
