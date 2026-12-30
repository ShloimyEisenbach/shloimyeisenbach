import * as React from "react";

import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
  type CarouselApi,
} from "@/components/ui/carousel";

const PROJECTS = [
  { id: "kitchen", title: "Kitchen remodel", meta: "12 photos · Oct 2026" },
  { id: "studio", title: "Garden studio", meta: "8 photos · Sep 2026" },
  { id: "loft", title: "Loft conversion", meta: "15 photos · Aug 2026" },
  { id: "porch", title: "Front porch", meta: "6 photos · Jul 2026" },
];

// The next card peeks in so there is visibly more. Cards embla reports in view, peek
// included, stay readable; cards fully out of view are inert, so Tab skips their links.
// Added here: `label`, `slides` (own cards instead of the sample ones), `slideClassName` and `edge`
// (the carousel runs to the screen edges and lines its cards up with the page margin).
function PeekCardsCarousel({
  label = "Recent projects",
  slides,
  slideClassName = "basis-4/5 @md:basis-2/5",
  edge = false,
}: {
  label?: string;
  slides?: { id: string; content: React.ReactNode }[];
  slideClassName?: string;
  edge?: boolean;
} = {}) {
  const root = React.useRef<HTMLDivElement>(null);
  const margin = () =>
    root.current ? parseFloat(getComputedStyle(root.current).getPropertyValue("--edge-px")) || 0 : 0;
  const count = slides?.length ?? PROJECTS.length;
  const [api, setApi] = React.useState<CarouselApi>();
  const [inView, setInView] = React.useState<number[] | null>(null);

  React.useEffect(() => {
    if (!api) return;
    const update = () => setInView(api.slidesInView());
    update();
    api.on("slidesInView", update);

    return () => {
      api.off("slidesInView", update);
    };
  }, [api]);

  return (
    <div
      ref={root}
      data-edge={edge || undefined}
      className={edge ? "@container w-full" : "@container mx-auto w-full max-w-3xl px-12"}
    >
      <Carousel
        aria-label={label}
        opts={{ align: edge ? margin : "start" }}
        setApi={setApi}
      >
        <CarouselContent>
          {slides?.map((slide, index) => (
            <CarouselItem
              key={slide.id}
              aria-label={`${index + 1} of ${count}`}
              inert={inView !== null && !inView.includes(index)}
              className={slideClassName}
            >
              {slide.content}
            </CarouselItem>
          ))}
          {!slides && PROJECTS.map((project, index) => (
            <CarouselItem
              key={project.id}
              aria-label={`${index + 1} of ${PROJECTS.length}`}
              inert={inView !== null && !inView.includes(index)}
              className="basis-4/5 @md:basis-2/5"
            >
              <Card>
                <CardHeader>
                  <CardTitle>{project.title}</CardTitle>
                  <CardDescription>{project.meta}</CardDescription>
                </CardHeader>
                <CardFooter>
                  <a
                    href={`/projects/${project.id}`}
                    className={buttonVariants({
                      variant: "outline",
                      size: "sm",
                    })}
                  >
                    View project
                    <span className="sr-only">: {project.title}</span>
                  </a>
                </CardFooter>
              </Card>
            </CarouselItem>
          ))}
        </CarouselContent>
        <CarouselPrevious />
        <CarouselNext />
      </Carousel>
    </div>
  );
}

export { PeekCardsCarousel };
