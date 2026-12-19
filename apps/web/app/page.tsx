import WinterMap from "@/components/atlas/WinterMap";

export default function Home() {
  return (
    <>
      <a className="skip-link" href="#nearby">Skip to nearby places</a>
      <main>
        <WinterMap />
      </main>
    </>
  );
}
