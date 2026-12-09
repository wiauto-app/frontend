export const FiltersTitle = ({
  title,
  total,
}: {
  title: string;
  total?: number;
}) => {
  return (
    <h1 className="text-xl font-bold flex gap-2">
      {`${total} ${title}`}
    </h1>
  );
};
