import Image from "next/image";
import ContactForm from "./ContactForm";

export const metadata = { title: "Contact ArtHub" };
export default function Contact() {
  return (
    <section className="wrap editorial contact-page">
      <div>
        <p className="eyebrow">Contact ArtHub</p>
        <h1>
          Get in <em>touch.</em>
        </h1>
        <p className="lead">
          Have a question about a piece, an order or your account? Send the team
          a message.
        </p>
        <div className="postcard" aria-hidden="true">
          <Image
            src="/art/tide.svg"
            alt=""
            width={600}
            height={540}
            unoptimized
          />
          <div>
            <span>ArtHub</span>
            <i />
            <i />
            <i />
          </div>
        </div>
        <p className="project-link">
          Interested in the code?{" "}
          <a href="https://github.com/kawser0x/ArtHub">Visit GitHub ↗</a>
        </p>
      </div>
      <ContactForm />
    </section>
  );
}
